import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organisations } from "@/lib/db/schema";
import { requireAuth } from "@/lib/authz";
import { logAudit } from "@/lib/audit";

/**
 * PATCH /api/admin/organisations/:id/verification { decision: "verify" | "reject", note? }
 * Platform admins only. A rejection must say what to fix; the facility sees
 * the note and can submit again.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authz = await requireAuth();
  if (authz.error) return authz.error;
  const { isPlatformAdmin, userId, userEmail } = authz.ctx;
  if (!isPlatformAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const orgId = parseInt(id);
  if (isNaN(orgId)) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  const body = await request.json().catch(() => ({}));
  const decision = body.decision;
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (decision !== "verify" && decision !== "reject") {
    return NextResponse.json({ error: "decision must be verify or reject" }, { status: 400 });
  }
  if (decision === "reject" && !note) {
    return NextResponse.json({ error: "Say what the facility needs to fix." }, { status: 400 });
  }

  const now = new Date();
  const [updated] = await db
    .update(organisations)
    .set({
      verificationStatus: decision === "verify" ? "verified" : "rejected",
      verificationReviewedAt: now,
      verificationReviewedBy: userId,
      verificationNote: decision === "reject" ? note : null,
      updatedAt: now,
    })
    .where(eq(organisations.id, orgId))
    .returning({ id: organisations.id, status: organisations.verificationStatus });
  if (!updated) return NextResponse.json({ error: "Organisation not found" }, { status: 404 });

  void logAudit({
    organisationId: orgId,
    userId,
    userEmail,
    action: decision === "verify" ? "facility_verification.verified" : "facility_verification.rejected",
    entityType: "organisation",
    entityId: orgId,
    details: note ? { note } : null,
  });
  return NextResponse.json(updated);
}
