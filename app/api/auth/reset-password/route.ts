import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { passwordResetTokens, users } from "@/lib/db/schema";
import { logAudit } from "@/lib/audit";
import { passwordProblem } from "@/lib/passwordPolicy";

/**
 * POST /api/auth/reset-password { token, password } — public (under /api/auth).
 * Sets a new password from a valid, unused, unexpired reset link, then
 * voids every other outstanding link for that user.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { token, password } = body as { token?: unknown; password?: unknown };
    if (typeof token !== "string" || !token) {
      return NextResponse.json({ error: "This reset link is invalid." }, { status: 400 });
    }
    const passwordError = passwordProblem(password);
    if (passwordError) {
      return NextResponse.json({ error: passwordError }, { status: 400 });
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const now = new Date();
    const [row] = await db
      .select({ id: passwordResetTokens.id, userId: passwordResetTokens.userId, email: users.email, organisationId: users.organisationId })
      .from(passwordResetTokens)
      .innerJoin(users, eq(users.id, passwordResetTokens.userId))
      .where(and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now),
        isNull(users.deletedAt),
      ))
      .limit(1);

    if (!row) {
      return NextResponse.json(
        { error: "This reset link has expired or was already used. Please ask for a new one." },
        { status: 400 },
      );
    }

    const hashed = await bcrypt.hash(password as string, 10);
    await db.transaction(async (tx) => {
      await tx.update(users).set({ password: hashed, updatedAt: now }).where(eq(users.id, row.userId));
      // Void this link and any other unused ones for the same account.
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(and(eq(passwordResetTokens.userId, row.userId), isNull(passwordResetTokens.usedAt)));
    });

    void logAudit({
      organisationId: row.organisationId,
      userId: row.userId,
      userEmail: row.email,
      action: "password_reset.completed",
      entityType: "auth",
    });
    return NextResponse.json({ message: "Your password has been changed. You can now sign in." });
  } catch (error) {
    console.error("[reset-password] error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
