import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { patientCoverages, eligibilityChecks } from "@/lib/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { requirePermission } from "@/lib/authz";
import { logAudit } from "@/lib/audit";
import { ELIGIBILITY_CHANNELS, ELIGIBILITY_RESULTS } from "@/lib/billing/coverage";
import { ELIGIBILITY_LOG } from "@/lib/billing/coverageAccess";

// POST /api/patients/[id]/coverages/[coverageId]/eligibility — record that
// staff verified this enrollee with the HMO (and what the HMO said).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; coverageId: string }> },
) {
  try {
    const authz = await requirePermission(ELIGIBILITY_LOG);
    if (authz.error) return authz.error;
    const { orgId, userId, userEmail } = authz.ctx;

    const p = await params;
    const patientId = parseInt(p.id);
    const coverageId = parseInt(p.coverageId);
    if (isNaN(patientId) || isNaN(coverageId)) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

    const [coverage] = await db
      .select({ id: patientCoverages.id })
      .from(patientCoverages)
      .where(and(
        eq(patientCoverages.id, coverageId),
        eq(patientCoverages.patientId, patientId),
        eq(patientCoverages.organisationId, orgId),
        isNull(patientCoverages.deletedAt),
      ))
      .limit(1);
    if (!coverage) return NextResponse.json({ error: "Coverage not found" }, { status: 404 });

    const body = await request.json();
    if (!(ELIGIBILITY_CHANNELS as readonly string[]).includes(body.channel)) {
      return NextResponse.json({ error: "Select how eligibility was checked" }, { status: 400 });
    }
    if (!(ELIGIBILITY_RESULTS as readonly string[]).includes(body.result)) {
      return NextResponse.json({ error: "Select the HMO's response" }, { status: 400 });
    }
    const reference = typeof body.reference === "string" && body.reference.trim() ? body.reference.trim() : null;
    const notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;
    if (body.result === "not_eligible" && !notes) {
      return NextResponse.json({ error: "Note the reason the HMO gave" }, { status: 400 });
    }

    // A check done earlier (e.g. a phone call on the day of treatment) can be
    // logged later with the date it happened. Past dates are stored at noon
    // WAT; the audit log keeps when it was actually entered.
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
    let checkedAt = new Date();
    let checkedOn: string | null = null;
    if (typeof body.checkedOn === "string" && body.checkedOn !== "" && body.checkedOn !== today) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.checkedOn) || isNaN(Date.parse(body.checkedOn))) {
        return NextResponse.json({ error: "Enter a valid date for the check" }, { status: 400 });
      }
      if (body.checkedOn > today) {
        return NextResponse.json({ error: "The check date can't be in the future" }, { status: 400 });
      }
      checkedOn = body.checkedOn;
      checkedAt = new Date(`${body.checkedOn}T12:00:00+01:00`);
    }

    const [check] = await db
      .insert(eligibilityChecks)
      .values({ organisationId: orgId, coverageId, patientId, channel: body.channel, result: body.result, reference, notes, checkedBy: userId, checkedAt })
      .returning();

    void logAudit({
      organisationId: orgId,
      userId,
      userEmail,
      action: "create",
      entityType: "eligibility_check",
      entityId: check.id,
      details: { patientId, coverageId, channel: check.channel, result: check.result, ...(checkedOn && { checkedOn, loggedLater: true }) },
    });

    return NextResponse.json(check, { status: 201 });
  } catch (error) {
    console.error("Error logging eligibility check:", error);
    return NextResponse.json({ error: "Failed to log eligibility check" }, { status: 500 });
  }
}
