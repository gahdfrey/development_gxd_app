import crypto from "crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { passwordResetTokens } from "@/lib/db/schema";
import { appBaseUrl, sendAccountEmail } from "@/lib/mailer";

// One-time "choose your password" links, shared by the forgot-password form
// and patient-portal invitations. Only a SHA-256 hash of each token is
// stored; /reset-password redeems it (app/api/auth/reset-password).

export function hashPasswordToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/** Creates a single-use link for userId, valid for ttlMinutes. */
export async function createPasswordLink(userId: number, ttlMinutes: number): Promise<string> {
  const token = crypto.randomBytes(32).toString("base64url");
  await db.insert(passwordResetTokens).values({
    userId,
    tokenHash: hashPasswordToken(token),
    expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
  });
  return `${appBaseUrl()}/reset-password?token=${token}`;
}

/**
 * A bcrypt hash of a random secret nobody is told. Accounts created for
 * someone else (patient-portal logins) get this, so they can only be used
 * after the owner sets a password through an emailed link.
 */
export async function unusablePasswordHash(): Promise<string> {
  return bcrypt.hash(crypto.randomBytes(32).toString("base64url"), 10);
}

/**
 * Passwords that were once handed out as shared defaults. Sign-in refuses
 * them (auth.ts) so accounts still on one must set a new password first.
 */
export const RETIRED_DEFAULT_PASSWORDS = new Set(["Password1"]);

export const PORTAL_INVITE_TTL_MINUTES = 7 * 24 * 60;

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Emails a new patient a link to set their portal password. */
export async function sendPortalInvite(p: { userId: number; email: string; firstname: string; facilityName: string }) {
  const link = await createPasswordLink(p.userId, PORTAL_INVITE_TTL_MINUTES);
  await sendAccountEmail(
    p.email,
    `Your ${p.facilityName} patient portal`,
    [
      `Hello ${p.firstname},`,
      "",
      `${p.facilityName} has set up a CareVault patient portal account for you, where you can see your appointments and results.`,
      "To choose your password and sign in, open this link within 7 days:",
      link,
      "",
      `After that, use "Forgot password?" on the sign-in page with this email address.`,
      "If you weren't expecting this, you can ignore this email.",
    ].join("\n"),
    `<p>Hello ${escapeHtml(p.firstname)},</p>
<p>${escapeHtml(p.facilityName)} has set up a CareVault patient portal account for you, where you can see your appointments and results.</p>
<p><a href="${link}">Choose your password</a> (this link works for 7 days).</p>
<p>After that, use <strong>Forgot password?</strong> on the sign-in page with this email address.</p>
<p>If you weren't expecting this, you can ignore this email.</p>`,
  );
}
