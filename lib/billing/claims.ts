import { db } from "@/lib/db";
import { emergencyCodeDueAt, EMERGENCY_CODE_HOURS } from "@/lib/billing/authorizations";
import { isPublicScheme } from "@/lib/insurance";
import {
  admissions,
  patientCharges,
  patients,
  users,
  hmoCharges,
  hmoAuthorizations,
  hmos,
  requests,
  prescriptions,
  visits,
  visitDiagnoses,
  eligibilityChecks,
  organisations,
  claimBatches,
} from "@/lib/db/schema";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

export type IssueSeverity = "error" | "warning";
export interface ClaimIssue {
  code:
    | "missing_auth_code"
    | "auth_expired"
    | "missing_membership"
    | "missing_diagnosis"
    | "late_submission"
    | "eligibility_unverified"
    | "duplicate_line"
    | "missing_nin"
    | "missing_service_code"
    | "emergency_code_late";
  severity: IssueSeverity;
  message: string;
}

/** WAT calendar date (YYYY-MM-DD) of a timestamp. */
function lagosDate(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
}

/** Start/end instants of a WAT (UTC+1) calendar month "YYYY-MM". */
export function monthBounds(month: string): { start: Date; end: Date } {
  const [y, m] = month.split("-").map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1, -1)), end: new Date(Date.UTC(y, m, 1, -1)) };
}

/**
 * Pre-submission checks ("claim scrubber") for HMO charge lines — the
 * reasons Nigerian HMOs most often reject or query claims:
 *  errors (fix before submitting): service needs authorization but has no
 *    code; the authorization had expired by the service date; no membership
 *    number on the claim.
 *  warnings (submit, but expect queries): no coded diagnosis on the visit;
 *    (NHIA and state schemes) no NIN or no NHIA service code; an emergency
 *    code obtained after 48 hours;
 *    past the HMO's submission window; eligibility not verified around the
 *    service date; duplicate-looking lines (same patient, service, day).
 */
export async function scrubCharges(
  executor: Executor,
  orgId: number,
  chargeIds: number[],
  asOf: Date = new Date(),
): Promise<Map<number, ClaimIssue[]>> {
  const result = new Map<number, ClaimIssue[]>();
  if (chargeIds.length === 0) return result;

  const charges = await executor
    .select({
      id: hmoCharges.id,
      patientId: hmoCharges.patientId,
      coverageId: hmoCharges.coverageId,
      itemType: hmoCharges.itemType,
      itemId: hmoCharges.itemId,
      description: hmoCharges.description,
      policyNumber: hmoCharges.policyNumber,
      requiresAuthorization: hmoCharges.requiresAuthorization,
      authorizationCode: hmoCharges.authorizationCode,
      authValidUntil: hmoAuthorizations.validUntil,
      serviceDate: hmoCharges.serviceDate,
      submissionDays: hmos.claimSubmissionDays,
      payerType: hmos.payerType,
      serviceCode: hmoCharges.serviceCode,
      nin: patients.nin,
      authIsEmergency: hmoAuthorizations.isEmergency,
      authRequestedAt: hmoAuthorizations.requestedAt,
      authRespondedAt: hmoAuthorizations.respondedAt,
    })
    .from(hmoCharges)
    .leftJoin(hmoAuthorizations, eq(hmoCharges.authorizationId, hmoAuthorizations.id))
    .leftJoin(hmos, eq(hmoCharges.hmoId, hmos.id))
    .leftJoin(patients, eq(hmoCharges.patientId, patients.id))
    .where(and(eq(hmoCharges.organisationId, orgId), inArray(hmoCharges.id, chargeIds)));

  const [context, diagnoses] = await Promise.all([
    getLineContext(executor, charges),
    getLineDiagnoses(executor, charges),
  ]);

  // Eligibility: an "eligible" check within the org's recheck window
  // before (or on) the service date.
  const [org] = await executor
    .select({ days: organisations.eligibilityRecheckDays })
    .from(organisations)
    .where(eq(organisations.id, orgId))
    .limit(1);
  const windowMs = (org?.days ?? 30) * 86_400_000;
  const coverageIds = [...new Set(charges.map((c) => c.coverageId).filter((v): v is number => v != null))];
  const checksByCoverage = new Map<number, Date[]>();
  if (coverageIds.length > 0) {
    const checks = await executor
      .select({ coverageId: eligibilityChecks.coverageId, checkedAt: eligibilityChecks.checkedAt })
      .from(eligibilityChecks)
      .where(and(inArray(eligibilityChecks.coverageId, coverageIds), eq(eligibilityChecks.result, "eligible")));
    for (const c of checks) {
      const list = checksByCoverage.get(c.coverageId) ?? [];
      list.push(c.checkedAt);
      checksByCoverage.set(c.coverageId, list);
    }
  }

  const dupKey = (c: (typeof charges)[number]) => `${c.patientId}|${c.description}|${context.get(c.id)?.chargeDate ?? lagosDate(c.serviceDate)}`;
  const dupCounts = new Map<string, number>();
  for (const c of charges) dupCounts.set(dupKey(c), (dupCounts.get(dupKey(c)) ?? 0) + 1);

  for (const c of charges) {
    const issues: ClaimIssue[] = [];
    const serviceDay = lagosDate(c.serviceDate);

    if (c.requiresAuthorization && !c.authorizationCode) {
      issues.push({ code: "missing_auth_code", severity: "error", message: "HMO requires an authorization code for this service" });
    }
    if (c.authorizationCode && c.authValidUntil && c.authValidUntil < serviceDay) {
      issues.push({ code: "auth_expired", severity: "error", message: `Authorization expired ${c.authValidUntil}, before the service date` });
    }
    if (!c.policyNumber) {
      issues.push({ code: "missing_membership", severity: "error", message: "No membership / policy number" });
    }
    // Vaccinations are preventive, so they carry no diagnosis.
    const appt = context.get(c.id)?.appointmentId ?? null;
    if (!diagnoses.has(c.id) && !context.get(c.id)?.isVaccine) {
      issues.push({
        code: "missing_diagnosis",
        severity: "warning",
        message: appt == null ? "Not linked to a consultation — no diagnosis on the claim" : "No ICD-11 diagnosis recorded on the consultation",
      });
    }
    if (isPublicScheme(c.payerType) && !c.nin) {
      issues.push({ code: "missing_nin", severity: "warning", message: "No NIN on the patient's record" });
    }
    if (isPublicScheme(c.payerType) && !c.serviceCode) {
      issues.push({ code: "missing_service_code", severity: "warning", message: "No NHIA code for this service" });
    }
    if (c.authIsEmergency && c.authRequestedAt && c.authRespondedAt) {
      const due = emergencyCodeDueAt({ isEmergency: true, requestedAt: c.authRequestedAt })!;
      if (c.authRespondedAt > due) {
        issues.push({ code: "emergency_code_late", severity: "warning", message: `Emergency code came after the ${EMERGENCY_CODE_HOURS}-hour limit` });
      }
    }
    if (c.submissionDays != null) {
      const deadline = new Date(c.serviceDate.getTime() + c.submissionDays * 86_400_000);
      if (asOf > deadline) {
        issues.push({ code: "late_submission", severity: "warning", message: `Past the HMO's ${c.submissionDays}-day submission window` });
      }
    }
    const checks = c.coverageId != null ? checksByCoverage.get(c.coverageId) ?? [] : [];
    const verified = checks.some((d) => d <= new Date(c.serviceDate.getTime() + 86_400_000) && c.serviceDate.getTime() - d.getTime() <= windowMs);
    if (!verified) {
      issues.push({ code: "eligibility_unverified", severity: "warning", message: "Eligibility wasn't verified around the service date" });
    }
    if ((dupCounts.get(dupKey(c)) ?? 0) > 1) {
      issues.push({ code: "duplicate_line", severity: "warning", message: "Same service for the same patient on the same day appears more than once" });
    }
    result.set(c.id, issues);
  }
  return result;
}

/** Next batch number for an HMO and month, e.g. CLM-LWH-202610-02. */
export async function nextBatchReference(executor: Executor, orgId: number, hmoId: number, month: string): Promise<string> {
  const [hmo] = await executor.select({ code: hmos.code, name: hmos.name }).from(hmos).where(eq(hmos.id, hmoId)).limit(1);
  const tag = (hmo?.code || (hmo?.name ?? "HMO").replace(/[^A-Za-z]/g, "").slice(0, 3) || "HMO").toUpperCase();
  const prefix = `CLM-${tag}-${month.replace("-", "")}-`;
  const [{ count }] = await executor
    .select({ count: sql<number>`count(*)::int` })
    .from(claimBatches)
    .where(and(eq(claimBatches.organisationId, orgId), sql`${claimBatches.reference} LIKE ${prefix + "%"}`));
  return `${prefix}${String(count + 1).padStart(2, "0")}`;
}

/** Closes a submitted batch once every line has a final outcome (paid / rejected). */
export async function closeBatchIfSettled(executor: Executor, batchId: number): Promise<void> {
  const [{ open }] = await executor
    .select({ open: sql<number>`count(*)::int` })
    .from(hmoCharges)
    .where(and(eq(hmoCharges.claimBatchId, batchId), sql`${hmoCharges.status} NOT IN ('paid', 'rejected')`));
  await executor
    .update(claimBatches)
    .set({ status: open === 0 ? "closed" : "submitted", updatedAt: new Date() })
    .where(and(eq(claimBatches.id, batchId), sql`${claimBatches.status} <> 'draft'`));
}

/** What a claim line needs to know about the bill item behind it. */
export interface LineContext {
  /** The consultation behind the item: its own, else its admission's. */
  appointmentId: number | null;
  admissionId: number | null;
  admittedAt: Date | null;
  dischargedAt: Date | null;
  /** Prescriber / requester, or the admitting doctor for ward charges. */
  doctorName: string | null;
  quantity: number;
  /** YYYY-MM-DD a bed day or service was given (its charge date); null for
   * tests and drugs, which go by the date they were settled. */
  chargeDate: string | null;
  isVaccine: boolean;
}

type LineRef = { id: number; itemType: string; itemId: number };

export async function getLineContext(executor: Executor, lines: LineRef[]): Promise<Map<number, LineContext>> {
  const ids = (type: string) => lines.filter((l) => l.itemType === type).map((l) => l.itemId);
  const [reqIds, rxIds, chargeIds] = [ids("request"), ids("prescription"), ids("charge")];
  const stay = {
    admissionId: admissions.id,
    stayAppointmentId: admissions.appointmentId,
    admittedAt: admissions.admittedAt,
    dischargedAt: admissions.dischargedAt,
  };
  const doctor = { firstname: users.firstname, lastname: users.lastname };
  const [reqs, rxs, chs] = await Promise.all([
    reqIds.length
      ? executor
          .select({ id: requests.id, appointmentId: requests.appointmentId, ...doctor })
          .from(requests)
          .leftJoin(users, eq(requests.requestedBy, users.id))
          .where(inArray(requests.id, reqIds))
      : Promise.resolve([]),
    rxIds.length
      ? executor
          .select({ id: prescriptions.id, appointmentId: prescriptions.appointmentId, ...stay, ...doctor })
          .from(prescriptions)
          .leftJoin(admissions, eq(prescriptions.admissionId, admissions.id))
          .leftJoin(users, eq(prescriptions.requestedBy, users.id))
          .where(inArray(prescriptions.id, rxIds))
      : Promise.resolve([]),
    chargeIds.length
      ? executor
          .select({
            id: patientCharges.id,
            appointmentId: patientCharges.appointmentId,
            quantity: patientCharges.quantity,
            chargeDate: patientCharges.chargeDate,
            sourceType: patientCharges.sourceType,
            ...stay,
            ...doctor,
          })
          .from(patientCharges)
          .leftJoin(admissions, eq(patientCharges.admissionId, admissions.id))
          .leftJoin(users, eq(admissions.admittingDoctorId, users.id))
          .where(inArray(patientCharges.id, chargeIds))
      : Promise.resolve([]),
  ]);

  const name = (d: { firstname: string | null; lastname: string | null }) => [d.firstname, d.lastname].filter(Boolean).join(" ") || null;
  const noStay = { admissionId: null, admittedAt: null, dischargedAt: null };
  const byItem = new Map<string, LineContext>();
  for (const r of reqs) {
    byItem.set(`request:${r.id}`, { ...noStay, appointmentId: r.appointmentId, doctorName: name(r), quantity: 1, chargeDate: null, isVaccine: false });
  }
  for (const r of rxs) {
    byItem.set(`prescription:${r.id}`, {
      appointmentId: r.appointmentId ?? r.stayAppointmentId,
      admissionId: r.admissionId,
      admittedAt: r.admittedAt,
      dischargedAt: r.dischargedAt,
      doctorName: name(r),
      quantity: 1,
      chargeDate: null,
      isVaccine: false,
    });
  }
  for (const c of chs) {
    byItem.set(`charge:${c.id}`, {
      appointmentId: c.appointmentId ?? c.stayAppointmentId,
      admissionId: c.admissionId,
      admittedAt: c.admittedAt,
      dischargedAt: c.dischargedAt,
      doctorName: name(c),
      quantity: c.quantity,
      chargeDate: c.chargeDate,
      isVaccine: c.sourceType === "vaccine",
    });
  }

  const result = new Map<number, LineContext>();
  for (const l of lines) {
    const ctx = byItem.get(`${l.itemType}:${l.itemId}`);
    if (ctx) result.set(l.id, ctx);
  }
  return result;
}

/**
 * ICD-11 diagnoses recorded on the consultation behind each charge line,
 * formatted "CODE Title; CODE Title" — printed on the claim. Ward charges and
 * inpatient drugs use the consultation the patient was admitted from.
 */
export async function getLineDiagnoses(executor: Executor, lines: LineRef[]): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  const context = await getLineContext(executor, lines);
  const apptIds = [...new Set([...context.values()].map((c) => c.appointmentId).filter((v): v is number => v != null))];
  if (apptIds.length === 0) return result;

  const rows = await executor
    .select({ appointmentId: visits.appointmentId, code: visitDiagnoses.icdCode, title: visitDiagnoses.icdTitle, type: visitDiagnoses.diagnosisType })
    .from(visitDiagnoses)
    .innerJoin(visits, eq(visitDiagnoses.visitId, visits.id))
    .where(and(inArray(visits.appointmentId, apptIds), isNotNull(visitDiagnoses.icdCode)));
  const byAppt = new Map<number, string[]>();
  for (const r of rows.sort((a, b) => (a.type === "primary" ? -1 : 0) - (b.type === "primary" ? -1 : 0))) {
    const list = byAppt.get(r.appointmentId) ?? [];
    list.push(`${r.code}${r.title ? ` ${r.title}` : ""}`);
    byAppt.set(r.appointmentId, list);
  }
  for (const l of lines) {
    const appt = context.get(l.id)?.appointmentId;
    const dx = appt != null ? byAppt.get(appt) : undefined;
    if (dx?.length) result.set(l.id, dx.join("; "));
  }
  return result;
}
