import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { claimBatches, hmoCharges, hmos, organisations, patientCoverages, patients, users } from "@/lib/db/schema";
import { and, asc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { requirePermission } from "@/lib/authz";
import { logAudit } from "@/lib/audit";
import { getLineContext, getLineDiagnoses, monthBounds, scrubCharges, type LineContext } from "@/lib/billing/claims";

type Params = { params: Promise<{ id: string }> };

async function loadBatch(orgId: number, idParam: string) {
  const id = parseInt(idParam);
  if (isNaN(id)) return null;
  const [batch] = await db
    .select({
      id: claimBatches.id,
      hmoId: claimBatches.hmoId,
      hmoName: hmos.name,
      hmoCode: hmos.code,
      hmoEmail: hmos.email,
      payerType: hmos.payerType,
      providerCode: hmos.providerCode,
      facilityName: organisations.name,
      facilityAddress: organisations.address,
      facilityPhone: organisations.phone,
      claimSubmissionDays: hmos.claimSubmissionDays,
      periodMonth: claimBatches.periodMonth,
      reference: claimBatches.reference,
      status: claimBatches.status,
      submittedAt: claimBatches.submittedAt,
      submissionChannel: claimBatches.submissionChannel,
      hmoReference: claimBatches.hmoReference,
      totalClaimed: claimBatches.totalClaimed,
      notes: claimBatches.notes,
      createdAt: claimBatches.createdAt,
      submittedByFirstname: users.firstname,
      submittedByLastname: users.lastname,
    })
    .from(claimBatches)
    .leftJoin(hmos, eq(claimBatches.hmoId, hmos.id))
    .leftJoin(users, eq(claimBatches.submittedBy, users.id))
    .leftJoin(organisations, eq(claimBatches.organisationId, organisations.id))
    .where(and(eq(claimBatches.id, id), eq(claimBatches.organisationId, orgId)))
    .limit(1);
  return batch && batch.status !== "cancelled" ? batch : null;
}

/** The parts of a line's context the claim form prints. */
function lineDetails(c: LineContext | undefined) {
  return {
    quantity: c?.quantity ?? 1,
    chargeDate: c?.chargeDate ?? null,
    doctorName: c?.doctorName ?? null,
    admissionId: c?.admissionId ?? null,
    admittedAt: c?.admittedAt ?? null,
    dischargedAt: c?.dischargedAt ?? null,
  };
}

// GET /api/claims/[id] — the batch, its lines and each line's pre-submission
// check results.
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const authz = await requirePermission([["finance", "view"]]);
    if (authz.error) return authz.error;
    const { orgId } = authz.ctx;

    const batch = await loadBatch(orgId, (await params).id);
    if (!batch) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

    const lines = await db
      .select({
        id: hmoCharges.id,
        patientId: hmoCharges.patientId,
        patientFirstname: patients.firstname,
        patientLastname: patients.lastname,
        patientMrn: patients.mrn,
        patientGender: patients.gender,
        patientDob: patients.dob,
        patientPhone: patients.phone,
        patientNin: patients.nin,
        programme: patientCoverages.programme,
        relationship: patientCoverages.relationship,
        principalName: patientCoverages.principalName,
        principalMembershipNumber: patientCoverages.principalMembershipNumber,
        registeredHere: patientCoverages.registeredHere,
        primaryProvider: patientCoverages.primaryProvider,
        serviceCode: hmoCharges.serviceCode,
        policyNumber: hmoCharges.policyNumber,
        itemType: hmoCharges.itemType,
        itemId: hmoCharges.itemId,
        description: hmoCharges.description,
        tariffPrice: hmoCharges.tariffPrice,
        hmoAmount: hmoCharges.hmoAmount,
        patientAmount: hmoCharges.patientAmount,
        authorizationCode: hmoCharges.authorizationCode,
        status: hmoCharges.status,
        statusNote: hmoCharges.statusNote,
        paidAmount: hmoCharges.paidAmount,
        paidAt: hmoCharges.paidAt,
        serviceDate: hmoCharges.serviceDate,
      })
      .from(hmoCharges)
      .leftJoin(patients, eq(hmoCharges.patientId, patients.id))
      .leftJoin(patientCoverages, eq(hmoCharges.coverageId, patientCoverages.id))
      .where(and(eq(hmoCharges.claimBatchId, batch.id), eq(hmoCharges.organisationId, orgId)))
      .orderBy(asc(hmoCharges.serviceDate), asc(patients.lastname));

    // Checks matter before submission (and are informative afterwards).
    const [issues, diagnoses, context] = await Promise.all([
      scrubCharges(db, orgId, lines.map((l) => l.id), batch.submittedAt ?? new Date()),
      getLineDiagnoses(db, lines),
      getLineContext(db, lines),
    ]);

    // Newly settled charges for this HMO/month not yet in any claim — a draft
    // can pull them in.
    let unbatchedCount = 0;
    if (batch.status === "draft") {
      const { start, end } = monthBounds(batch.periodMonth);
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(hmoCharges)
        .where(and(
          eq(hmoCharges.organisationId, orgId),
          eq(hmoCharges.hmoId, batch.hmoId),
          eq(hmoCharges.status, "unclaimed"),
          isNull(hmoCharges.claimBatchId),
          gte(hmoCharges.serviceDate, start),
          lt(hmoCharges.serviceDate, end),
        ));
      unbatchedCount = count;
    }

    return NextResponse.json(
      {
        ...batch,
        unbatchedCount,
        lines: lines.map((l) => ({ ...l, ...lineDetails(context.get(l.id)), diagnosis: diagnoses.get(l.id) ?? null, issues: issues.get(l.id) ?? [] })),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error fetching claim:", error);
    return NextResponse.json({ error: "Failed to fetch claim" }, { status: 500 });
  }
}

/**
 * PATCH /api/claims/[id] — Body: { action, ... }
 *   remove_lines { chargeIds }     draft: take lines out (back to unclaimed, unbatched)
 *   add_unbatched                  draft: pull in new unclaimed charges for the HMO/month
 *   edit_line { chargeId, policyNumber?, authorizationCode?, serviceCode?, applyToPatient? }
 *                                  draft: correct a line's membership number,
 *                                  authorization code and/or the payer's service code. A new code is one the desk typed,
 *                                  so it drops the link to the old authorization (and
 *                                  its expiry). applyToPatient sets the membership
 *                                  number on all the patient's lines in this claim.
 *   submit { submissionChannel, hmoReference?, allowErrors? }
 *                                  draft → submitted; lines → claimed; total snapshotted.
 *                                  Refused while lines have check errors unless allowErrors.
 *   update { hmoReference?, notes? }
 *   cancel                         draft: discard the batch, releasing its lines
 */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const authz = await requirePermission([["finance", "edit"]]);
    if (authz.error) return authz.error;
    const { orgId, userId, userEmail } = authz.ctx;

    const batch = await loadBatch(orgId, (await params).id);
    if (!batch) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

    const body = await request.json();
    const action = body.action as string;
    const now = new Date();
    const text = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
    const draftOnly = () =>
      batch.status !== "draft"
        ? NextResponse.json({ error: "This claim has already been submitted" }, { status: 409 })
        : null;
    let details: Record<string, unknown> = {};

    switch (action) {
      case "remove_lines": {
        const err = draftOnly();
        if (err) return err;
        const ids: number[] = Array.isArray(body.chargeIds) ? body.chargeIds.filter(Number.isInteger) : [];
        if (ids.length === 0) return NextResponse.json({ error: "Select lines to remove" }, { status: 400 });
        const removed = await db
          .update(hmoCharges)
          .set({ claimBatchId: null, updatedAt: now })
          .where(and(eq(hmoCharges.claimBatchId, batch.id), inArray(hmoCharges.id, ids)))
          .returning({ id: hmoCharges.id });
        details = { removed: removed.map((r) => r.id) };
        break;
      }
      case "add_unbatched": {
        const err = draftOnly();
        if (err) return err;
        const { start, end } = monthBounds(batch.periodMonth);
        const added = await db
          .update(hmoCharges)
          .set({ claimBatchId: batch.id, updatedAt: now })
          .where(and(
            eq(hmoCharges.organisationId, orgId),
            eq(hmoCharges.hmoId, batch.hmoId),
            eq(hmoCharges.status, "unclaimed"),
            isNull(hmoCharges.claimBatchId),
            gte(hmoCharges.serviceDate, start),
            lt(hmoCharges.serviceDate, end),
          ))
          .returning({ id: hmoCharges.id });
        details = { added: added.length };
        break;
      }
      case "edit_line": {
        const err = draftOnly();
        if (err) return err;
        const chargeId = Number(body.chargeId);
        if (!Number.isInteger(chargeId)) return NextResponse.json({ error: "Select a line" }, { status: 400 });
        const [line] = await db
          .select({ id: hmoCharges.id, patientId: hmoCharges.patientId, policyNumber: hmoCharges.policyNumber, authorizationCode: hmoCharges.authorizationCode, serviceCode: hmoCharges.serviceCode })
          .from(hmoCharges)
          .where(and(eq(hmoCharges.id, chargeId), eq(hmoCharges.claimBatchId, batch.id), eq(hmoCharges.organisationId, orgId)))
          .limit(1);
        if (!line) return NextResponse.json({ error: "Line not found in this claim" }, { status: 404 });

        const policyNumber = body.policyNumber !== undefined ? text(body.policyNumber) : undefined;
        const authorizationCode = body.authorizationCode !== undefined ? text(body.authorizationCode) : undefined;
        const policyChanged = policyNumber !== undefined && policyNumber !== line.policyNumber;
        const codeChanged = authorizationCode !== undefined && authorizationCode !== line.authorizationCode;
        const serviceCode = body.serviceCode !== undefined ? text(body.serviceCode) : undefined;
        const serviceCodeChanged = serviceCode !== undefined && serviceCode !== line.serviceCode;
        if (!policyChanged && !codeChanged && !serviceCodeChanged) return NextResponse.json({ error: "Nothing changed" }, { status: 400 });

        await db.transaction(async (tx) => {
          if (codeChanged) {
            await tx
              .update(hmoCharges)
              .set({ authorizationCode, authorizationId: null, updatedAt: now })
              .where(eq(hmoCharges.id, line.id));
          }
          if (serviceCodeChanged) {
            await tx.update(hmoCharges).set({ serviceCode, updatedAt: now }).where(eq(hmoCharges.id, line.id));
          }
          if (policyChanged) {
            await tx
              .update(hmoCharges)
              .set({ policyNumber, updatedAt: now })
              .where(
                body.applyToPatient === true
                  ? and(eq(hmoCharges.claimBatchId, batch.id), eq(hmoCharges.patientId, line.patientId))
                  : eq(hmoCharges.id, line.id),
              );
          }
        });
        details = {
          chargeId: line.id,
          ...(policyChanged && { policyNumber: { from: line.policyNumber, to: policyNumber }, applyToPatient: body.applyToPatient === true }),
          ...(serviceCodeChanged && { serviceCode: { from: line.serviceCode, to: serviceCode } }),
          ...(codeChanged && { authorizationCode: { from: line.authorizationCode, to: authorizationCode } }),
        };
        break;
      }
      case "submit": {
        const err = draftOnly();
        if (err) return err;
        const channel = text(body.submissionChannel);
        if (!channel || !["email", "hmo_portal", "hand_delivery", "other"].includes(channel)) {
          return NextResponse.json({ error: "Select how the claim was submitted" }, { status: 400 });
        }
        const lines = await db.select({ id: hmoCharges.id, hmoAmount: hmoCharges.hmoAmount }).from(hmoCharges).where(eq(hmoCharges.claimBatchId, batch.id));
        if (lines.length === 0) return NextResponse.json({ error: "The claim has no lines" }, { status: 400 });
        const issues = await scrubCharges(db, orgId, lines.map((l) => l.id));
        const errorLines = [...issues.values()].filter((list) => list.some((i) => i.severity === "error")).length;
        if (errorLines > 0 && body.allowErrors !== true) {
          return NextResponse.json(
            { error: `${errorLines} line${errorLines === 1 ? " has" : "s have"} errors the HMO is likely to reject. Fix or remove them, or confirm to submit anyway.`, errorLines },
            { status: 409 },
          );
        }
        const total = lines.reduce((s, l) => s + l.hmoAmount, 0);
        await db.transaction(async (tx) => {
          await tx
            .update(claimBatches)
            .set({ status: "submitted", submittedAt: now, submittedBy: userId, submissionChannel: channel, hmoReference: text(body.hmoReference), totalClaimed: total, updatedAt: now })
            .where(eq(claimBatches.id, batch.id));
          await tx.update(hmoCharges).set({ status: "claimed", updatedAt: now }).where(eq(hmoCharges.claimBatchId, batch.id));
        });
        details = { lines: lines.length, total, errorLinesSubmitted: errorLines, channel };
        break;
      }
      case "update": {
        await db
          .update(claimBatches)
          .set({
            ...(body.hmoReference !== undefined && { hmoReference: text(body.hmoReference) }),
            ...(body.notes !== undefined && { notes: text(body.notes) }),
            updatedAt: now,
          })
          .where(eq(claimBatches.id, batch.id));
        details = { hmoReference: body.hmoReference, notes: body.notes };
        break;
      }
      case "cancel": {
        const err = draftOnly();
        if (err) return err;
        await db.transaction(async (tx) => {
          await tx.update(hmoCharges).set({ claimBatchId: null, updatedAt: now }).where(eq(hmoCharges.claimBatchId, batch.id));
          await tx.update(claimBatches).set({ status: "cancelled", updatedAt: now }).where(eq(claimBatches.id, batch.id));
        });
        break;
      }
      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }

    void logAudit({
      organisationId: orgId,
      userId,
      userEmail,
      action: `claim_batch.${action}`,
      entityType: "claim_batch",
      entityId: batch.id,
      details: { reference: batch.reference, ...details },
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Error updating claim:", error);
    return NextResponse.json({ error: "Failed to update claim" }, { status: 500 });
  }
}
