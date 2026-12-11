import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organisations } from "@/lib/db/schema";
import { requireAuth } from "@/lib/authz";
import { logAudit } from "@/lib/audit";
import { isMfaRequired } from "@/lib/mfa";
import { getFacilityVerification } from "@/lib/facilityVerification";

/**
 * The signed-in user's facility verification.
 *   GET  → status and submitted details (any staff member, for the banner)
 *   POST { cacNumber, facilityLicenceNumber, medicalDirectorName,
 *          medicalDirectorMdcn } → submit for review (Superadmins only)
 */
export async function GET() {
  const authz = await requireAuth();
  if (authz.error) return authz.error;
  const { orgId, roleName, isPlatformAdmin } = authz.ctx;
  const v = await getFacilityVerification(orgId);
  if (!v) return NextResponse.json({ error: "Facility not found" }, { status: 404 });
  return NextResponse.json({ ...v, canSubmit: isMfaRequired(roleName, isPlatformAdmin) });
}

export async function POST(request: NextRequest) {
  const authz = await requireAuth();
  if (authz.error) return authz.error;
  const { orgId, userId, userEmail, roleName, isPlatformAdmin } = authz.ctx;
  // Same group as those who must use two-step sign-in: the facility's owners.
  if (!isMfaRequired(roleName, isPlatformAdmin)) {
    return NextResponse.json({ error: "Only a Superadmin can submit the facility's details." }, { status: 403 });
  }

  const current = await getFacilityVerification(orgId);
  if (!current) return NextResponse.json({ error: "Facility not found" }, { status: 404 });
  if (current.status === "verified") {
    return NextResponse.json({ error: "Your facility is already verified." }, { status: 409 });
  }

  const body = await request.json().catch(() => ({}));
  const field = (k: string) => (typeof body[k] === "string" ? body[k].trim() : "");
  const details = {
    cacNumber: field("cacNumber"),
    facilityLicenceNumber: field("facilityLicenceNumber"),
    medicalDirectorName: field("medicalDirectorName"),
    medicalDirectorMdcn: field("medicalDirectorMdcn"),
  };
  const missing = Object.entries(details).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    return NextResponse.json({ error: "Please fill in every field.", missing }, { status: 400 });
  }
  if (Object.values(details).some((v) => v.length > 200)) {
    return NextResponse.json({ error: "One of the fields is too long." }, { status: 400 });
  }

  const now = new Date();
  await db
    .update(organisations)
    .set({ ...details, verificationStatus: "submitted", verificationSubmittedAt: now, verificationNote: null, updatedAt: now })
    .where(eq(organisations.id, orgId));

  void logAudit({ organisationId: orgId, userId, userEmail, action: "facility_verification.submitted", entityType: "organisation", entityId: orgId, details });
  return NextResponse.json({ status: "submitted" });
}
