import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { passwordResetTokens, users } from "@/lib/db/schema";
import { logAudit } from "@/lib/audit";
import { appBaseUrl, sendAccountEmail } from "@/lib/mailer";
import { normalizeEmail } from "@/lib/utils/normalizeEmail";

/**
 * POST /api/auth/forgot-password { email } — public (under /api/auth).
 *
 * Always answers with the same message, whether or not the email has an
 * account, so the form can't be used to find out who uses CareVault.
 * Sends a single-use link valid for RESET_TTL_MINUTES; only the token's
 * SHA-256 hash is stored.
 */
const RESET_TTL_MINUTES = 30;
const MAX_LINKS_PER_HOUR = 3;
const GENERIC_REPLY = {
  message: "If an account exists for that email, we've sent a link to reset the password. It expires in 30 minutes.",
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    if (typeof body.email !== "string" || !body.email.trim()) {
      return NextResponse.json({ error: "Please enter your email address." }, { status: 400 });
    }
    const email = normalizeEmail(body.email);

    const [user] = await db
      .select({ id: users.id, email: users.email, firstname: users.firstname, organisationId: users.organisationId })
      .from(users)
      .where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)))
      .limit(1);

    if (!user) {
      void logAudit({ action: "password_reset.requested", entityType: "auth", userEmail: email, details: { result: "unknown_email" } });
      return NextResponse.json(GENERIC_REPLY);
    }

    // Throttle: stops the form being used to flood someone's inbox.
    const [{ recent }] = await db
      .select({ recent: sql<number>`count(*)::int` })
      .from(passwordResetTokens)
      .where(and(eq(passwordResetTokens.userId, user.id), gte(passwordResetTokens.createdAt, new Date(Date.now() - 60 * 60 * 1000))));
    if (recent >= MAX_LINKS_PER_HOUR) {
      void logAudit({ organisationId: user.organisationId, userId: user.id, userEmail: user.email, action: "password_reset.requested", entityType: "auth", details: { result: "throttled" } });
      return NextResponse.json(GENERIC_REPLY);
    }

    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000),
    });

    const link = `${appBaseUrl()}/reset-password?token=${token}`;
    try {
      await sendAccountEmail(
        user.email,
        "Reset your CareVault password",
        [
          `Hello ${user.firstname},`,
          "",
          "Someone asked to reset the password for your CareVault account.",
          `To choose a new password, open this link within ${RESET_TTL_MINUTES} minutes:`,
          link,
          "",
          "If you didn't ask for this, you can ignore this email. Your password won't change.",
        ].join("\n"),
        `<p>Hello ${escapeHtml(user.firstname)},</p>
<p>Someone asked to reset the password for your CareVault account.</p>
<p><a href="${link}">Choose a new password</a> (this link expires in ${RESET_TTL_MINUTES} minutes).</p>
<p>If you didn't ask for this, you can ignore this email. Your password won't change.</p>`,
      );
    } catch (err) {
      // Same reply as success, so a mail failure can't reveal that the
      // account exists. The failure is in the server log and audit trail.
      console.error("[forgot-password] could not send reset email:", err);
      void logAudit({ organisationId: user.organisationId, userId: user.id, userEmail: user.email, action: "password_reset.requested", entityType: "auth", details: { result: "email_failed" } });
      return NextResponse.json(GENERIC_REPLY);
    }

    void logAudit({ organisationId: user.organisationId, userId: user.id, userEmail: user.email, action: "password_reset.requested", entityType: "auth", details: { result: "sent" } });
    return NextResponse.json(GENERIC_REPLY);
  } catch (error) {
    console.error("[forgot-password] error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
