import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { requireAuth } from "@/lib/authz";
import { unstable_update } from "@/auth";
import { logAudit } from "@/lib/audit";
import {
  decryptMfaSecret,
  encryptMfaSecret,
  generateMfaSecret,
  isMfaRequired,
  otpauthUri,
  verifyTotp,
} from "@/lib/mfa";

/**
 * Two-step sign-in for the signed-in user.
 *   GET                              → { enabled, required }
 *   POST { action: "start" }         → new secret + QR code (not active yet)
 *   POST { action: "confirm", code } → activates it once a code checks out
 *   DELETE { password, code }        → turns it off (not allowed when required)
 */
async function loadUser(userId: number) {
  const [row] = await db
    .select({ email: users.email, password: users.password, mfaSecret: users.mfaSecret, mfaEnabledAt: users.mfaEnabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row;
}

export async function GET() {
  const authz = await requireAuth();
  if (authz.error) return authz.error;
  const { userId, roleName, isPlatformAdmin } = authz.ctx;
  const user = await loadUser(userId);
  return NextResponse.json({
    enabled: Boolean(user?.mfaEnabledAt),
    required: isMfaRequired(roleName, isPlatformAdmin),
  });
}

export async function POST(request: NextRequest) {
  const authz = await requireAuth();
  if (authz.error) return authz.error;
  const { userId, orgId, userEmail } = authz.ctx;
  const body = await request.json().catch(() => ({}));
  const user = await loadUser(userId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (body.action === "start") {
    if (user.mfaEnabledAt) {
      return NextResponse.json({ error: "Two-step sign-in is already on." }, { status: 409 });
    }
    const secret = generateMfaSecret();
    await db.update(users).set({ mfaSecret: encryptMfaSecret(secret), updatedAt: new Date() }).where(eq(users.id, userId));
    const uri = otpauthUri(user.email, secret);
    const qrDataUrl = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
    return NextResponse.json({ secret, qrDataUrl });
  }

  if (body.action === "confirm") {
    if (user.mfaEnabledAt) return NextResponse.json({ enabled: true });
    if (!user.mfaSecret) {
      return NextResponse.json({ error: "Start the setup first." }, { status: 400 });
    }
    const code = typeof body.code === "string" ? body.code : "";
    if (!verifyTotp(decryptMfaSecret(user.mfaSecret), code)) {
      return NextResponse.json(
        { error: "That code didn't match. Check the time on your phone is correct and try the newest code." },
        { status: 400 },
      );
    }
    await db.update(users).set({ mfaEnabledAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
    void logAudit({ organisationId: orgId, userId, userEmail, action: "mfa.enabled", entityType: "user", entityId: userId });
    // Re-issue the session so a Superadmin's "set up two-step sign-in"
    // block lifts straight away (the jwt callback re-reads the database).
    await unstable_update({});
    return NextResponse.json({ enabled: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function DELETE(request: NextRequest) {
  const authz = await requireAuth();
  if (authz.error) return authz.error;
  const { userId, orgId, userEmail, roleName, isPlatformAdmin } = authz.ctx;
  if (isMfaRequired(roleName, isPlatformAdmin)) {
    return NextResponse.json({ error: "Two-step sign-in is required for your role and can't be turned off." }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const user = await loadUser(userId);
  if (!user?.mfaEnabledAt || !user.mfaSecret) return NextResponse.json({ enabled: false });

  const passwordOk = typeof body.password === "string" && (await bcrypt.compare(body.password, user.password));
  const codeOk = typeof body.code === "string" && verifyTotp(decryptMfaSecret(user.mfaSecret), body.code);
  if (!passwordOk || !codeOk) {
    return NextResponse.json({ error: "Your password or code is incorrect." }, { status: 400 });
  }
  await db.update(users).set({ mfaSecret: null, mfaEnabledAt: null, updatedAt: new Date() }).where(eq(users.id, userId));
  void logAudit({ organisationId: orgId, userId, userEmail, action: "mfa.disabled", entityType: "user", entityId: userId });
  return NextResponse.json({ enabled: false });
}
