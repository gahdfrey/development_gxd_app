import "dotenv/config";
import { db } from "./index";
import {
  appointments,
  eligibilityChecks,
  hmoAuthorizationItems,
  hmoAuthorizations,
  hmoCharges,
  hmos,
  labTests,
  patientCoverages,
  patients,
  requests,
  roles,
  users,
  visitDiagnoses,
  visits,
} from "./schema";
import { and, eq, isNull } from "drizzle-orm";
import { priceBillItems, itemKey } from "../billing/pricing";
import { settleHmoItems } from "../billing/settle";
import { syncPatientMirror } from "../billing/coverage";

/**
 * Test data for Finance → Claims: five "Claimtest" patients covered by the
 * Test Health HMO (code THH), each treated and settled on a set day in
 * November 2026, so a November claim shows every pre-submission check:
 *
 *   Adaeze  — clean lines (diagnosis, eligibility, valid authorization) → Ready
 *   Bola    — service needing authorization, settled with no code       → error
 *   Chidi   — no membership no., no consultation, no eligibility check,
 *             same test twice on one day                                → error + warnings
 *   Dayo    — authorization expired before the service date             → error
 *   Emeka   — treated 2 Nov, past the HMO's 21-day submission window    → warning
 *
 * Bills are settled through the real billing code (priceBillItems +
 * settleHmoItems), then each HMO charge's service date is moved to its
 * scenario day. Also sets the THH submission window to 21 days.
 * Refuses to run twice. Local/dev databases only.
 *
 *   npx tsx lib/db/seed-claims-test.ts
 */

const ORG_ID = 1;
const LASTNAME = "Claimtest";

function at(day: string, time = "10:00"): Date {
  return new Date(`${day}T${time}:00+01:00`); // WAT
}

async function seed() {
  const [existing] = await db
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.organisationId, ORG_ID), eq(patients.lastname, LASTNAME)))
    .limit(1);
  if (existing) {
    console.log("Claims test data already exists (patients named \"… Claimtest\"). Nothing to do.");
    process.exit(0);
  }

  const [hmo] = await db
    .select()
    .from(hmos)
    .where(and(eq(hmos.organisationId, ORG_ID), eq(hmos.code, "THH"), isNull(hmos.deletedAt)))
    .limit(1);
  if (!hmo) throw new Error("No HMO with code THH in organisation 1");

  const [doctor] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(and(eq(users.organisationId, ORG_ID), eq(roles.name, "Doctor")))
    .limit(1);
  if (!doctor) throw new Error("No user with the Doctor role in organisation 1");

  const tests = await db.select().from(labTests).where(eq(labTests.organisationId, ORG_ID));
  const findTest = (name: string) => {
    const t = tests.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!t) throw new Error(`Lab test "${name}" not found`);
    return t;
  };
  const xray = findTest("x-ray"); // on the THH tariff, no authorization needed
  const pt = findTest("PT"); // on the THH tariff, no authorization needed
  const fbc = findTest("Full Blood Count"); // THH: 10% co-pay, needs authorization

  const dx = {
    malaria: { code: "1F40.Z", title: "Malaria due to Plasmodium falciparum, unspecified" },
    pneumonia: { code: "CA40.Z", title: "Pneumonia, organism unspecified" },
    diabetes: { code: "5A11", title: "Type 2 diabetes mellitus" },
    hypertension: { code: "BA00.Z", title: "Essential hypertension, unspecified" },
  };

  await db.update(hmos).set({ claimSubmissionDays: 21, updatedAt: new Date() }).where(eq(hmos.id, hmo.id));

  type Order = { test: typeof xray; day: string; time?: string };
  type Scenario = {
    firstname: string;
    gender: "male" | "female";
    membership: string | null;
    eligibleOn: string | null;
    diagnosis: { code: string; title: string } | null; // null = orders not linked to a consultation
    orders: Order[];
    auth?: { code: string; validUntil: string; forTest: typeof xray };
  };

  const scenarios: Scenario[] = [
    {
      firstname: "Adaeze", gender: "female", membership: "THH-1001", eligibleOn: "2026-11-09", diagnosis: dx.malaria,
      orders: [{ test: fbc, day: "2026-11-10" }, { test: pt, day: "2026-11-10", time: "10:30" }],
      auth: { code: "THH-AUTH-1001", validUntil: "2026-11-30", forTest: fbc },
    },
    {
      firstname: "Bola", gender: "male", membership: "THH-1002", eligibleOn: "2026-11-14", diagnosis: dx.pneumonia,
      orders: [{ test: fbc, day: "2026-11-14" }, { test: xray, day: "2026-11-14", time: "11:00" }],
    },
    {
      firstname: "Chidi", gender: "male", membership: null, eligibleOn: null, diagnosis: null,
      orders: [{ test: xray, day: "2026-11-18" }, { test: xray, day: "2026-11-18", time: "15:00" }],
    },
    {
      firstname: "Dayo", gender: "female", membership: "THH-1004", eligibleOn: "2026-11-20", diagnosis: dx.diabetes,
      orders: [{ test: fbc, day: "2026-11-21" }],
      auth: { code: "THH-AUTH-1004", validUntil: "2026-11-15", forTest: fbc },
    },
    {
      firstname: "Emeka", gender: "male", membership: "THH-1005", eligibleOn: "2026-11-02", diagnosis: dx.hypertension,
      orders: [{ test: pt, day: "2026-11-02" }, { test: xray, day: "2026-11-25" }],
    },
  ];

  const summary: string[] = [];
  for (const [i, s] of scenarios.entries()) {
    await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(patients)
        .values({
          organisationId: ORG_ID,
          firstname: s.firstname,
          lastname: LASTNAME,
          gender: s.gender,
          dob: `198${i}-03-1${i}`,
          countryCode: "+234",
          phone: `80100000${String(i).padStart(2, "0")}`,
          insuranceType: "hmo",
        })
        .returning({ id: patients.id });
      await tx.update(patients).set({ mrn: `MRN-${ORG_ID}-${String(p.id).padStart(6, "0")}` }).where(eq(patients.id, p.id));

      const [cov] = await tx
        .insert(patientCoverages)
        .values({ organisationId: ORG_ID, patientId: p.id, hmoId: hmo.id, membershipNumber: s.membership, planName: "Standard", validFrom: "2026-01-01", status: "active", notes: "Claims test data" })
        .returning({ id: patientCoverages.id });
      if (s.eligibleOn) {
        await tx.insert(eligibilityChecks).values({ organisationId: ORG_ID, coverageId: cov.id, patientId: p.id, channel: "phone", result: "eligible", reference: "TEST", checkedAt: at(s.eligibleOn, "09:00") });
      }
      await syncPatientMirror(tx, p.id);

      let appointmentId: number | null = null;
      if (s.diagnosis) {
        const day = s.orders[0].day;
        const [appt] = await tx
          .insert(appointments)
          .values({ organisationId: ORG_ID, patientId: p.id, doctorId: doctor.id, appointmentDate: day, appointmentTime: "09:30", status: "completed", createdAt: at(day, "09:00") })
          .returning({ id: appointments.id });
        appointmentId = appt.id;
        const [visit] = await tx
          .insert(visits)
          .values({ organisationId: ORG_ID, appointmentId: appt.id, patientId: p.id, doctorId: doctor.id, doctorNotes: "Claims test consultation", durationMinutes: 20, startTime: at(day, "09:30"), endTime: at(day, "09:50") })
          .returning({ id: visits.id });
        await tx.insert(visitDiagnoses).values({ organisationId: ORG_ID, visitId: visit.id, patientId: p.id, icdCode: s.diagnosis.code, icdTitle: s.diagnosis.title, diagnosisType: "primary", recordedBy: doctor.id });
      }

      for (const o of s.orders) {
        const when = at(o.day, o.time);
        const [req] = await tx
          .insert(requests)
          .values({ organisationId: ORG_ID, patientId: p.id, departmentId: o.test.departmentId, testId: o.test.id, requestedBy: doctor.id, appointmentId, status: "completed", createdAt: when, updatedAt: when })
          .returning({ id: requests.id });

        if (s.auth && s.auth.forTest.id === o.test.id) {
          const [auth] = await tx
            .insert(hmoAuthorizations)
            .values({ organisationId: ORG_ID, patientId: p.id, coverageId: cov.id, hmoId: hmo.id, status: "approved", source: "manual", channel: "phone", requestedAt: when, sentAt: when, respondedAt: when, code: s.auth.code, validUntil: s.auth.validUntil, notes: "Claims test data" })
            .returning({ id: hmoAuthorizations.id });
          await tx.insert(hmoAuthorizationItems).values({ authorizationId: auth.id, itemType: "request", itemId: req.id, description: o.test.name });
        }

        const priced = await priceBillItems(ORG_ID, [{ itemType: "request", itemId: req.id }], tx);
        const item = priced.get(itemKey("request", req.id));
        if (item?.basis !== "covered") throw new Error(`${s.firstname} / ${o.test.name}: priced as ${item?.basis}, expected covered`);
        await tx.update(requests).set({ paymentStatus: "paid" }).where(eq(requests.id, req.id));
        await settleHmoItems(tx, ORG_ID, [...priced.values()], { actorId: null });
        const [charge] = await tx
          .update(hmoCharges)
          .set({ serviceDate: when, createdAt: when })
          .where(and(eq(hmoCharges.itemType, "request"), eq(hmoCharges.itemId, req.id)))
          .returning();
        summary.push(
          `${s.firstname.padEnd(7)} ${o.day}  ${o.test.name.padEnd(17)} HMO ₦${charge.hmoAmount.toLocaleString().padStart(6)}  co-pay ₦${charge.patientAmount}  auth ${charge.authorizationCode ?? "—"}`,
        );
      }
    });
  }

  console.log(`Seeded claims test data for ${hmo.name} (THH), organisation ${ORG_ID}. Submission window set to 21 days.`);
  for (const line of summary) console.log("  " + line);
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
