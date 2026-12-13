import { and, eq, ilike } from "drizzle-orm";
import { normalizeEmail } from "@/lib/utils/normalizeEmail";
import { db } from "@/lib/db";
import { organisations, roles, users } from "@/lib/db/schema";
import { sendPortalInvite, unusablePasswordHash } from "@/lib/passwordTokens";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

/**
 * Create the patient-portal login for a patient. Patients sign in with their
 * email; the username is firstname.lastname, with the patient id appended
 * when that's already taken in the facility.
 *
 * The account starts with a random password nobody knows. The patient sets
 * their own through the link from invitePatientToPortal() (or "Forgot
 * password?"), so no one can sign in as them just by knowing their email.
 * Returns the new user's id.
 */
export async function createPatientPortalAccount(
  exec: Executor,
  p: { orgId: number; patientId: number; firstname: string; lastname: string; email: string },
) {
  const baseUsername = `${p.firstname.toLowerCase().trim()}.${p.lastname.toLowerCase().trim()}`;
  const [patientRole, existingUsername, hashedPassword] = await Promise.all([
    exec.select({ id: roles.id }).from(roles)
      .where(and(ilike(roles.name, "patient"), eq(roles.organisationId, p.orgId)))
      .limit(1).then(r => r[0]),
    exec.select({ id: users.id }).from(users)
      .where(and(eq(users.username, baseUsername), eq(users.organisationId, p.orgId)))
      .limit(1).then(r => r[0]),
    unusablePasswordHash(),
  ]);

  const username = existingUsername ? `${baseUsername}${p.patientId}` : baseUsername;

  const [created] = await exec.insert(users).values({
    organisationId: p.orgId,
    firstname: p.firstname,
    lastname: p.lastname,
    username,
    email: normalizeEmail(p.email),
    password: hashedPassword,
    roleId: patientRole?.id ?? null,
    patientId: p.patientId,
  }).returning({ id: users.id });
  return created.id;
}

/**
 * Email the patient a link to set their portal password. Best effort: a
 * failure (e.g. SMTP not configured) is logged, and the patient can still
 * use "Forgot password?" later. Call after the account is committed.
 */
export async function invitePatientToPortal(p: { userId: number; orgId: number; email: string; firstname: string }) {
  try {
    const [org] = await db
      .select({ name: organisations.name })
      .from(organisations)
      .where(eq(organisations.id, p.orgId))
      .limit(1);
    await sendPortalInvite({
      userId: p.userId,
      email: normalizeEmail(p.email),
      firstname: p.firstname,
      facilityName: org?.name ?? "Your hospital",
    });
  } catch (err) {
    console.warn("[patientPortal] could not send portal invite:", err);
  }
}
