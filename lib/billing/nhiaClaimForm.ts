// The printed claim for NHIA and state scheme payers: a cover page, then one
// form per enrollee. Browser-safe.
import { programmeLabel } from "@/lib/insurance";

export interface NhiaClaimLine {
  patientId: number;
  patientFirstname: string | null;
  patientLastname: string | null;
  patientMrn: string | null;
  patientGender: string | null;
  patientDob: string | null;
  patientPhone: string | null;
  patientNin: string | null;
  policyNumber: string | null;
  programme: string | null;
  relationship: string | null;
  principalName: string | null;
  principalMembershipNumber: string | null;
  registeredHere: boolean | null;
  primaryProvider: string | null;
  serviceCode: string | null;
  description: string | null;
  quantity: number;
  tariffPrice: number;
  patientAmount: number;
  hmoAmount: number;
  authorizationCode: string | null;
  diagnosis: string | null;
  doctorName: string | null;
  admissionId: number | null;
  admittedAt: string | null;
  dischargedAt: string | null;
  serviceDate: string;
  chargeDate: string | null;
}

export interface NhiaClaim {
  reference: string;
  hmoName: string | null;
  providerCode: string | null;
  facilityName: string | null;
  facilityAddress: string | null;
  facilityPhone: string | null;
  lines: NhiaClaimLine[];
}

const lagosDate = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });

/** The day a service was given: the charge date for ward charges, else the day it was settled. */
export function claimLineDate(l: { chargeDate: string | null; serviceDate: string }): string {
  return l.chargeDate ?? lagosDate(l.serviceDate);
}

const MEMBER_TYPE: Record<string, string> = { principal: "Principal", spouse: "Spouse", child: "Child", other: "Other dependant" };

export const memberType = (relationship: string | null) => (relationship ? MEMBER_TYPE[relationship] ?? relationship : null);

const escapeHtml = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const amount = (n: number) => n.toLocaleString("en-NG");
const total = (lines: NhiaClaimLine[], key: "tariffPrice" | "patientAmount" | "hmoAmount") => lines.reduce((s, l) => s + l[key], 0);
const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))];
const patientName = (l: NhiaClaimLine) => `${l.patientLastname ?? ""} ${l.patientFirstname ?? ""}`.trim();

function field(label: string, value: string | null | undefined): string {
  return `<div><span>${escapeHtml(label)}</span>${value ? escapeHtml(value) : "&nbsp;"}</div>`;
}

function enrolleeForm(claim: NhiaClaim, lines: NhiaClaimLine[]): string {
  const p = lines[0];
  const stays = distinct(
    lines.map((l) => (l.admissionId && l.admittedAt ? `${lagosDate(l.admittedAt)} to ${l.dischargedAt ? lagosDate(l.dischargedAt) : "still admitted"}` : null)),
  );
  const doctors = distinct(lines.map((l) => l.doctorName));
  const rows = lines
    .map(
      (l) => `<tr>
        <td>${claimLineDate(l)}</td><td>${escapeHtml(l.serviceCode)}</td><td>${escapeHtml(l.description)}</td>
        <td class="num">${l.quantity}</td><td>${escapeHtml(l.authorizationCode)}</td>
        <td class="num">${amount(l.tariffPrice)}</td><td class="num">${amount(l.patientAmount)}</td><td class="num">${amount(l.hmoAmount)}</td>
      </tr>`,
    )
    .join("");
  return `<section>
    <header><strong>${escapeHtml(claim.facilityName)}</strong><span>Claim ${escapeHtml(claim.reference)}</span></header>
    <h2>Enrollee claim form</h2>
    <div class="grid">
      ${field("Provider number", claim.providerCode)}
      ${field("HMO / scheme", claim.hmoName)}
      ${field("Enrollee", patientName(p))}
      ${field("NHIS / NHIA number", p.policyNumber)}
      ${field("Sex", p.patientGender)}
      ${field("Date of birth", p.patientDob)}
      ${field("NIN", p.patientNin)}
      ${field("Phone", p.patientPhone)}
      ${field("Programme", programmeLabel(p.programme))}
      ${field("Member type", memberType(p.relationship))}
      ${p.relationship && p.relationship !== "principal" ? field("Principal", [p.principalName, p.principalMembershipNumber].filter(Boolean).join(" · ")) : ""}
      ${field("Hospital number", p.patientMrn)}
      ${field("Registered hospital", p.registeredHere ? claim.facilityName : p.primaryProvider)}
      ${field("Admitted", stays.join("; ") || "Outpatient")}
    </div>
    ${field("Diagnosis (ICD-11)", distinct(lines.map((l) => l.diagnosis)).join("; "))}
    <table>
      <thead><tr><th>Date</th><th>Code</th><th>Service</th><th class="num">Qty</th><th>Authorisation</th><th class="num">Tariff (NGN)</th><th class="num">Co-pay (NGN)</th><th class="num">Claim (NGN)</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="5">Total</td><td class="num">${amount(total(lines, "tariffPrice"))}</td><td class="num">${amount(total(lines, "patientAmount"))}</td><td class="num">${amount(total(lines, "hmoAmount"))}</td></tr></tfoot>
    </table>
    <div class="sign">
      <div>Attending doctor: ${escapeHtml(doctors.join(", "))}<br/>Signature and date</div>
      <div>Enrollee or representative<br/>Signature and date</div>
    </div>
  </section>`;
}

/** The whole claim as a printable HTML page. monthLabel e.g. "October 2026". */
export function nhiaClaimHtml(claim: NhiaClaim, monthLabel: string): string {
  const byPatient = new Map<number, NhiaClaimLine[]>();
  for (const l of claim.lines) byPatient.set(l.patientId, [...(byPatient.get(l.patientId) ?? []), l]);
  const patients = [...byPatient.values()].sort((a, b) => patientName(a[0]).localeCompare(patientName(b[0])));
  const summary = patients
    .map(
      (lines, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(patientName(lines[0]))}</td><td>${escapeHtml(lines[0].policyNumber)}</td>
        <td class="num">${lines.length}</td><td class="num">${amount(total(lines, "hmoAmount"))}</td></tr>`,
    )
    .join("");
  return `<!doctype html><html><head><title>${escapeHtml(claim.reference)}</title><style>
    body{font-family:system-ui,sans-serif;font-size:12px;color:#111;margin:24px}
    h1{font-size:18px;margin:0 0 8px} h2{font-size:15px;margin:12px 0 8px}
    section{page-break-before:always} header{display:flex;justify-content:space-between;border-bottom:1px solid #111;padding-bottom:6px}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 16px;margin:8px 0} .grid span,section>div>span{display:block;color:#555;font-size:10px}
    table{width:100%;border-collapse:collapse;margin-top:12px} tr{page-break-inside:avoid}
    th,td{border:1px solid #ccc;padding:5px;text-align:left;vertical-align:top} th{background:#f3f4f6}
    .num{text-align:right} tfoot td{font-weight:600}
    .sign{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:56px} .sign div{border-top:1px solid #111;padding-top:6px}
  </style></head><body>
    <h1>Claim ${escapeHtml(claim.reference)}</h1>
    <div class="grid">
      ${field("Hospital", claim.facilityName)}
      ${field("Provider number", claim.providerCode)}
      ${field("Hospital contact", [claim.facilityAddress, claim.facilityPhone].filter(Boolean).join(" · "))}
      ${field("HMO / scheme", claim.hmoName)}
      ${field("Service month", monthLabel)}
      ${field("Total claimed", `NGN ${amount(total(claim.lines, "hmoAmount"))}`)}
    </div>
    <table>
      <thead><tr><th>#</th><th>Enrollee</th><th>NHIS / NHIA number</th><th class="num">Services</th><th class="num">Claim (NGN)</th></tr></thead>
      <tbody>${summary}</tbody>
      <tfoot><tr><td colspan="3">Total: ${patients.length} enrollee${patients.length === 1 ? "" : "s"}</td><td class="num">${claim.lines.length}</td><td class="num">${amount(total(claim.lines, "hmoAmount"))}</td></tr></tfoot>
    </table>
    ${patients.map((lines) => enrolleeForm(claim, lines)).join("")}
  </body></html>`;
}
