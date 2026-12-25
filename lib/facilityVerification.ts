import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organisations } from "@/lib/db/schema";

// Facility verification (KYB). Self sign-ups start "unverified"; the
// facility submits its registration details, a platform admin reviews them,
// and only a "verified" facility can register patients. Setup pages and
// everything else stay usable meanwhile, so a facility can get ready.
export type VerificationStatus = "unverified" | "submitted" | "verified" | "rejected";

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  unverified: "Not yet verified",
  submitted: "Awaiting review",
  verified: "Verified",
  rejected: "Needs changes",
};

export async function getFacilityVerification(orgId: number) {
  const [row] = await db
    .select({
      status: organisations.verificationStatus,
      cacNumber: organisations.cacNumber,
      facilityLicenceNumber: organisations.facilityLicenceNumber,
      medicalDirectorName: organisations.medicalDirectorName,
      medicalDirectorMdcn: organisations.medicalDirectorMdcn,
      submittedAt: organisations.verificationSubmittedAt,
      reviewedAt: organisations.verificationReviewedAt,
      note: organisations.verificationNote,
    })
    .from(organisations)
    .where(eq(organisations.id, orgId))
    .limit(1);
  return row ?? null;
}

/** Null when the facility may register patients, otherwise the reason. */
export async function patientRegistrationBlockedReason(orgId: number): Promise<string | null> {
  const v = await getFacilityVerification(orgId);
  if (!v || v.status === "verified") return null;
  return v.status === "submitted"
    ? "Your facility's details are being reviewed. You can register patients once CareVault has verified your facility."
    : "Your facility must be verified before you can register patients. A Superadmin can submit your facility's registration details under Settings → Facility verification.";
}

/** Who may submit the facility's details for verification. */
export function canSubmitVerification(roleName: string | null | undefined, isPlatformAdmin: boolean): boolean {
  return isPlatformAdmin || /super\s*admin/i.test(roleName ?? "");
}
