// Mirrors lib/billing/pricing.ts#billingSummary — the per-item "who pays what"
// the finance APIs attach when called with ?withBilling=1.
export interface BillingSummary {
  basis: "self_pay" | "covered" | "capitated" | "excluded" | "not_listed" | "auth_declined";
  price: number | null;
  /** HMO tariff when the item is on the tariff (also for auth_declined). */
  tariffPrice: number | null;
  /** What will be claimed from the payer (0 when capitated). */
  hmoAmount: number;
  /** What the payer takes care of, claimed or through capitation. */
  payerCovers: number;
  patientAmount: number;
  hmoName: string | null;
  copayPercent: number;
  requiresAuthorization: boolean;
  /** Primary care for an enrollee registered at another hospital: needs a
   * referral or emergency code. */
  registeredElsewhere: boolean;
  coverageId: number | null;
  /** No recent "eligible" check within the org's recheck window. */
  eligibilityStale: boolean;
  lastEligibility: { checkedAt: string; result: string } | null;
  /** The item's current HMO pre-authorization, if any. */
  authorization?: AuthorizationSummary | null;
}

export interface AuthorizationSummary {
  id: number;
  status: "pending" | "approved" | "denied" | "cancelled";
  code: string | null;
  validUntil: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  sla: { minutes: number; breached: boolean } | null;
}

/** NHIA one-hour response rule (mirrors lib/billing/authorizations.ts). */
export const AUTH_SLA_MINUTES = 60;

/** "12 h left" / "3 h overdue" for an emergency's 48-hour code deadline. */
export function codeDeadline(codeDueAt: string, now: number): { overdue: boolean; label: string } {
  const minutes = Math.round((new Date(codeDueAt).getTime() - now) / 60_000);
  const size = Math.abs(minutes) < 60 ? `${Math.abs(minutes)} min` : `${Math.floor(Math.abs(minutes) / 60)} h`;
  return { overdue: minutes <= 0, label: minutes <= 0 ? `${size} overdue` : `${size} left` };
}

/** Finance-wide reminder while emergencies are waiting for their code. */
export function emergencyCodeSummary(pending: { codeDueAt: string | null }[], now = Date.now()): { overdue: boolean; text: string } | null {
  const due = pending.map((p) => p.codeDueAt).filter((d): d is string => d != null).sort();
  if (due.length === 0) return null;
  const overdue = due.filter((d) => codeDeadline(d, now).overdue).length;
  const waiting = `${due.length} emergenc${due.length === 1 ? "y is" : "ies are"} waiting for an authorization code`;
  return {
    overdue: overdue > 0,
    text: overdue > 0 ? `${waiting}, ${overdue} past the 48-hour limit.` : `${waiting}. NHIA allows 48 hours: the next has ${codeDeadline(due[0], now).label}.`,
  };
}

export function todayInLagos(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
}

/** An unpaid item the finance desk is about to settle. */
export interface SettleTarget {
  itemType: "request" | "prescription" | "charge";
  itemId: number;
  label: string;
  patientId: number | null;
  patientName: string;
  basePrice: number | null;
  billing: BillingSummary | null;
}

export function naira(amount: number | null | undefined): string {
  return amount != null ? `₦${amount.toLocaleString()}` : "—";
}

export const PAYER_TYPE_LABEL: Record<string, string> = {
  hmo: "Private HMO",
  nhia: "NHIA",
  state_scheme: "State scheme",
  corporate: "Corporate",
};
