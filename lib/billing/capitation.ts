import { db } from "@/lib/db";
import { capitatedServices, capitationPayments, hmos, patientCoverages, patients } from "@/lib/db/schema";
import { and, desc, eq, gte, isNull, lt, lte, sql } from "drizzle-orm";
import { monthBounds } from "@/lib/billing/claims";
import { todayInLagos } from "@/lib/billing/coverage";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export type CapitationPaymentValues = {
  hmoId: number;
  periodMonth: string;
  enrolleeCount: number | null;
  ratePerEnrollee: number | null;
  amountReceived: number;
  receivedDate: string;
  reference: string | null;
  notes: string | null;
};

/** Validates a capitation payment (create, or a full edit). */
export function validateCapitationPayment(input: Record<string, unknown>): { error: string } | { value: CapitationPaymentValues } {
  const text = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
  const whole = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  const MAX_INT = 2_147_483_647;
  const valid = (n: number | null) => n === null || (Number.isInteger(n) && n > 0 && n <= MAX_INT);

  const hmoId = Number(input.hmoId);
  if (!Number.isInteger(hmoId) || hmoId <= 0) return { error: "Select the HMO or scheme" };
  const periodMonth = text(input.periodMonth);
  if (!periodMonth || !MONTH_RE.test(periodMonth)) return { error: "Select the month the payment is for" };
  const amountReceived = whole(input.amountReceived);
  if (amountReceived === null || !valid(amountReceived)) return { error: "Amount received must be a whole Naira amount" };
  const receivedDate = text(input.receivedDate);
  if (!receivedDate || !/^\d{4}-\d{2}-\d{2}$/.test(receivedDate) || isNaN(Date.parse(receivedDate))) {
    return { error: "Enter the date it was received" };
  }
  if (receivedDate > todayInLagos()) return { error: "The date received can't be in the future" };
  const enrolleeCount = whole(input.enrolleeCount);
  const ratePerEnrollee = whole(input.ratePerEnrollee);
  if (!valid(enrolleeCount) || !valid(ratePerEnrollee)) return { error: "Enrollees and rate must be whole numbers above 0" };

  return {
    value: { hmoId, periodMonth, enrolleeCount, ratePerEnrollee, amountReceived, receivedDate, reference: text(input.reference), notes: text(input.notes) },
  };
}

/** Whether a payer is one of this organisation's current payers. */
export async function isOrgPayer(executor: Executor, orgId: number, hmoId: number): Promise<boolean> {
  const [row] = await executor
    .select({ id: hmos.id })
    .from(hmos)
    .where(and(eq(hmos.id, hmoId), eq(hmos.organisationId, orgId), isNull(hmos.deletedAt)))
    .limit(1);
  return !!row;
}

export interface CapitationFilter {
  from: string; // YYYY-MM, inclusive
  to: string;
  hmoId?: number;
}

/**
 * Capitation received against the care given for it. "Care" is the
 * capitated_services total at the payer's own tariff (less co-pays), i.e.
 * what the same services would have earned per service — not the hospital's
 * cost of providing them. Payments count in the month they're for; care in
 * the month it was settled.
 */
export async function getCapitationReport(executor: Executor, orgId: number, filter: CapitationFilter) {
  const { start } = monthBounds(filter.from);
  const { end } = monthBounds(filter.to);
  const month = sql<string>`to_char(${capitatedServices.serviceDate} AT TIME ZONE 'Africa/Lagos', 'YYYY-MM')`;
  const careWhere = and(
    eq(capitatedServices.organisationId, orgId),
    gte(capitatedServices.serviceDate, start),
    lt(capitatedServices.serviceDate, end),
    ...(filter.hmoId ? [eq(capitatedServices.hmoId, filter.hmoId)] : []),
  );
  const careValue = sql<number>`coalesce(sum(${capitatedServices.capitatedAmount}), 0)::float8`;
  const services = sql<number>`count(*)::int`;

  const [payments, careByMonth, careByHmo, topServices, enrollees, payers] = await Promise.all([
    executor
      .select({
        id: capitationPayments.id,
        hmoId: capitationPayments.hmoId,
        hmoName: hmos.name,
        periodMonth: capitationPayments.periodMonth,
        enrolleeCount: capitationPayments.enrolleeCount,
        ratePerEnrollee: capitationPayments.ratePerEnrollee,
        amountReceived: capitationPayments.amountReceived,
        receivedDate: capitationPayments.receivedDate,
        reference: capitationPayments.reference,
        notes: capitationPayments.notes,
      })
      .from(capitationPayments)
      .innerJoin(hmos, eq(capitationPayments.hmoId, hmos.id))
      .where(and(
        eq(capitationPayments.organisationId, orgId),
        isNull(capitationPayments.deletedAt),
        gte(capitationPayments.periodMonth, filter.from),
        lte(capitationPayments.periodMonth, filter.to),
        ...(filter.hmoId ? [eq(capitationPayments.hmoId, filter.hmoId)] : []),
      ))
      .orderBy(desc(capitationPayments.periodMonth), desc(capitationPayments.receivedDate), desc(capitationPayments.id)),
    executor.select({ month, value: careValue }).from(capitatedServices).where(careWhere).groupBy(month),
    executor
      .select({
        hmoId: capitatedServices.hmoId,
        value: careValue,
        services,
        patients: sql<number>`count(distinct ${capitatedServices.patientId})::int`,
      })
      .from(capitatedServices)
      .where(careWhere)
      .groupBy(capitatedServices.hmoId),
    executor
      .select({ description: capitatedServices.description, services, value: careValue })
      .from(capitatedServices)
      .where(careWhere)
      .groupBy(capitatedServices.description)
      .orderBy(desc(careValue))
      .limit(10),
    // Patients on file as registered here now, to compare with the HMO's count.
    executor
      .select({ hmoId: patientCoverages.hmoId, count: sql<number>`count(distinct ${patientCoverages.patientId})::int` })
      .from(patientCoverages)
      .innerJoin(patients, eq(patientCoverages.patientId, patients.id))
      .where(and(
        eq(patientCoverages.organisationId, orgId),
        eq(patientCoverages.status, "active"),
        eq(patientCoverages.registeredHere, true),
        isNull(patientCoverages.deletedAt),
        isNull(patients.deletedAt),
        ...(filter.hmoId ? [eq(patientCoverages.hmoId, filter.hmoId)] : []),
      ))
      .groupBy(patientCoverages.hmoId),
    executor.select({ id: hmos.id, name: hmos.name }).from(hmos).where(eq(hmos.organisationId, orgId)),
  ]);

  const expected = (p: (typeof payments)[number]) =>
    p.enrolleeCount != null && p.ratePerEnrollee != null ? p.enrolleeCount * p.ratePerEnrollee : null;
  const sum = (rows: typeof payments) => rows.reduce((s, p) => s + p.amountReceived, 0);

  const care = new Map(careByHmo.map((c) => [c.hmoId, c]));
  const registered = new Map(enrollees.map((e) => [e.hmoId, e.count]));
  const hmoIds = new Set([...payments.map((p) => p.hmoId), ...care.keys(), ...registered.keys()]);
  const byHmo = payers
    .filter((h) => hmoIds.has(h.id))
    .map((h) => {
      const received = sum(payments.filter((p) => p.hmoId === h.id));
      const c = care.get(h.id);
      return {
        hmoId: h.id,
        hmoName: h.name,
        registeredEnrollees: registered.get(h.id) ?? 0,
        received,
        careValue: c?.value ?? 0,
        balance: received - (c?.value ?? 0),
        services: c?.services ?? 0,
        patients: c?.patients ?? 0,
      };
    })
    .sort((a, b) => a.balance - b.balance);

  const careMonths = new Map(careByMonth.map((c) => [c.month, c.value]));
  const months = [...new Set([...payments.map((p) => p.periodMonth), ...careMonths.keys()])].sort().reverse();
  const byMonth = months.map((m) => {
    const received = sum(payments.filter((p) => p.periodMonth === m));
    const value = careMonths.get(m) ?? 0;
    return { month: m, received, careValue: value, balance: received - value };
  });

  return { payments: payments.map((p) => ({ ...p, expected: expected(p) })), byHmo, byMonth, topServices };
}
