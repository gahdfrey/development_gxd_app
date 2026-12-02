import { db } from "@/lib/db";
import { cashierShifts, payments, paymentItems, paymentTenders } from "@/lib/db/schema";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { PricedItem } from "@/lib/billing/pricing";
import { isDeskChannel, SPLIT_CHANNEL, type DeskChannel } from "@/lib/billing/deskChannels";

export { DESK_CHANNELS, SHIFT_STATUS_LABEL, SPLIT_CHANNEL, isDeskChannel, type DeskChannel } from "@/lib/billing/deskChannels";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

export async function getOpenShift(executor: Executor, orgId: number, userId: number) {
  const [shift] = await executor
    .select()
    .from(cashierShifts)
    .where(and(eq(cashierShifts.organisationId, orgId), eq(cashierShifts.userId, userId), eq(cashierShifts.status, "open")))
    .limit(1);
  return shift ?? null;
}

/**
 * What the shift's desk payments add up to, per channel. Sums tenders, so a
 * split payment (₦30,000 cash + ₦20,000 transfer) lands in both buckets;
 * `count` is the number of payments, not tenders.
 */
export async function shiftTotals(executor: Executor, shiftId: number) {
  const rows = await executor
    .select({
      channel: paymentTenders.channel,
      total: sql<number>`coalesce(sum(${paymentTenders.amount}), 0)::int`,
      count: sql<number>`count(distinct ${payments.id})::int`,
    })
    .from(paymentTenders)
    .innerJoin(payments, eq(paymentTenders.paymentId, payments.id))
    .where(and(eq(payments.shiftId, shiftId), eq(payments.status, "success")))
    .groupBy(paymentTenders.channel);
  const [{ count }] = await executor
    .select({ count: sql<number>`count(*)::int` })
    .from(payments)
    .where(and(eq(payments.shiftId, shiftId), eq(payments.status, "success")));
  const by = (c: DeskChannel) => rows.find((r) => r.channel === c)?.total ?? 0;
  return { cash: by("cash"), pos: by("pos"), transfer: by("transfer"), count };
}

/** One part of a desk payment: how much came in through which channel. */
export interface DeskTender {
  channel: DeskChannel;
  amount: number;
  /** POS slip RRN/STAN, or a transfer reference. */
  reference: string | null;
}

export interface DeskPaymentInput {
  tenders: DeskTender[];
}

/** Most tenders one payment may be split into. */
export const MAX_TENDERS = 4;

/**
 * A split payment's parts no longer add up to what the patient owes — the
 * amount was re-priced inside the settle transaction (an auth code typed for
 * an item the HMO had declined). Thrown to roll the settlement back; routes
 * turn it into a 409 via deskErrorResponse.
 */
export class DeskTenderMismatch extends Error {
  constructor(public readonly expected: number) {
    super(`The amount due changed to ₦${expected.toLocaleString()} — re-enter how the patient paid`);
  }
}

/** Route catch-block helper: a DeskTenderMismatch as a 409 body, else null. */
export function deskErrorResponse(e: unknown): { error: string; status: 409 } | null {
  return e instanceof DeskTenderMismatch ? { error: e.message, status: 409 } : null;
}

const cleanRef = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 64) : null);

/**
 * Reads the tenders from a request body. Accepts
 *   { tenders: [{ channel, amount, reference? }, ...] }   (split or single), or
 *   { channel, posReference? }                            (legacy single channel, for `amount`).
 * Returns an error string when invalid. `amount` null = whatever the tenders
 * add up to (admission bill payments, where the cashier types the amount).
 */
export function parseTenders(
  body: { tenders?: unknown; channel?: unknown; posReference?: unknown },
  amount: number | null,
): DeskTender[] | string {
  if (body.tenders === undefined) {
    if (!isDeskChannel(body.channel)) return "Choose how the patient paid: cash, POS or bank transfer";
    if (amount == null) return "Enter the amount received";
    return [{ channel: body.channel, amount, reference: cleanRef(body.posReference) }];
  }
  if (!Array.isArray(body.tenders) || body.tenders.length === 0) return "Choose how the patient paid: cash, POS or bank transfer";
  if (body.tenders.length > MAX_TENDERS) return `A payment can be split ${MAX_TENDERS} ways at most`;
  const tenders: DeskTender[] = [];
  for (const t of body.tenders as { channel?: unknown; amount?: unknown; reference?: unknown }[]) {
    if (!isDeskChannel(t?.channel)) return "Choose cash, POS or bank transfer for each part";
    const n = parseAmount(t.amount);
    if (n == null || n <= 0) return "Enter each part of the payment in whole Naira";
    tenders.push({ channel: t.channel, amount: n, reference: cleanRef(t.reference) });
  }
  const sum = tenders.reduce((s, t) => s + t.amount, 0);
  if (amount != null && sum !== amount) {
    return `The parts add up to ₦${sum.toLocaleString()} but ₦${amount.toLocaleString()} is due`;
  }
  return tenders;
}

/**
 * Validates the desk-payment part of a "mark paid" request body and finds the
 * cashier's open shift. Every desk settlement needs an open shift — even one
 * where the patient pays nothing (an item fully billed to the HMO) — so each
 * "mark paid" is tied to the cashier and shift that recorded it. How the
 * patient paid (tenders) is only asked for when money changes hands, and the
 * tenders must add up to exactly `amount`.
 */
export async function prepareDeskPayment(
  orgId: number,
  userId: number,
  body: { tenders?: unknown; channel?: unknown; posReference?: unknown },
  amount: number,
  /** The open shift if already looked up (e.g. in parallel with pricing); omitted = look it up. */
  openShift?: Awaited<ReturnType<typeof getOpenShift>>,
): Promise<{ desk: (DeskPaymentInput & { shiftId: number }) | null } | { error: string; status: number; code?: string }> {
  const shift = openShift !== undefined ? openShift : await getOpenShift(db, orgId, userId);
  if (!shift) {
    return { error: "Open your cashier shift before recording payments", status: 409, code: "NO_OPEN_SHIFT" };
  }
  if (amount <= 0) return { desk: null };
  const tenders = parseTenders(body, amount);
  if (typeof tenders === "string") return { error: tenders, status: 400 };
  return { desk: { tenders, shiftId: shift.id } };
}

/**
 * Inserts a desk payment row plus its tenders. payments.channel is the single
 * channel, or "split"; posReference keeps the first POS slip for older views.
 */
export async function insertDeskPayment(
  tx: Tx,
  {
    orgId,
    userId,
    patientId,
    desk,
    referencePrefix,
  }: { orgId: number; userId: number; patientId: number; desk: DeskPaymentInput & { shiftId: number }; referencePrefix: string },
) {
  const amount = desk.tenders.reduce((s, t) => s + t.amount, 0);
  const [payment] = await tx
    .insert(payments)
    .values({
      organisationId: orgId,
      patientId,
      amount,
      status: "success",
      method: "desk",
      purpose: "bill",
      initiatedBy: "staff",
      confirmedBy: userId,
      gatewayReference: `${referencePrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      shiftId: desk.shiftId,
      channel: desk.tenders.length === 1 ? desk.tenders[0].channel : SPLIT_CHANNEL,
      posReference: desk.tenders.find((t) => t.channel === "pos" && t.reference)?.reference ?? null,
    })
    .returning({ id: payments.id });
  await tx.insert(paymentTenders).values(
    desk.tenders.map((t) => ({ organisationId: orgId, paymentId: payment.id, channel: t.channel, amount: t.amount, reference: t.reference })),
  );
  return { paymentId: payment.id, amount };
}

/**
 * Records money collected at the desk as a real payment (method "desk") in
 * the cashier's shift, with one payment item per settled bill line and one
 * tender per channel part. Call in the same transaction that flips the items
 * to paid, with the items as finally priced (see settleHmoItems' return value).
 * If re-pricing changed what the patient owes, a single tender just follows
 * the new amount; a split one throws DeskTenderMismatch (rolls back).
 */
export async function recordDeskPayment(
  tx: Tx,
  { orgId, userId, desk, items }: { orgId: number; userId: number; desk: DeskPaymentInput & { shiftId: number }; items: PricedItem[] },
) {
  const lines = items.filter((i) => i.patientAmount > 0);
  const amount = lines.reduce((s, i) => s + i.patientAmount, 0);
  if (amount <= 0) return null;
  let tenders = desk.tenders;
  if (tenders.reduce((s, t) => s + t.amount, 0) !== amount) {
    if (tenders.length !== 1) throw new DeskTenderMismatch(amount);
    tenders = [{ ...tenders[0], amount }];
  }
  const { paymentId } = await insertDeskPayment(tx, {
    orgId,
    userId,
    patientId: lines[0].patientId,
    desk: { ...desk, tenders },
    referencePrefix: `cv_desk_${desk.shiftId}`,
  });
  await tx.insert(paymentItems).values(lines.map((i) => ({ paymentId, itemType: i.itemType, itemId: i.itemId, amount: i.patientAmount })));
  return { paymentId, amount };
}

/** Tenders for a set of payments, keyed by payment id, in the order taken. */
export async function getTenders(executor: Executor, paymentIds: number[]) {
  const byPayment = new Map<number, { channel: string; amount: number; reference: string | null }[]>();
  if (paymentIds.length === 0) return byPayment;
  const rows = await executor
    .select({ paymentId: paymentTenders.paymentId, channel: paymentTenders.channel, amount: paymentTenders.amount, reference: paymentTenders.reference })
    .from(paymentTenders)
    .where(inArray(paymentTenders.paymentId, paymentIds))
    .orderBy(asc(paymentTenders.id));
  for (const { paymentId, ...t } of rows) byPayment.set(paymentId, [...(byPayment.get(paymentId) ?? []), t]);
  return byPayment;
}

/** Parses a counted amount from the close form (whole Naira, ≥ 0). */
export function parseAmount(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(/,/g, "")) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : null;
}
