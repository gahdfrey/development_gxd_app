import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { requirePermission } from "@/lib/authz";
import { logAudit } from "@/lib/audit";

/**
 * DELETE /api/users/:id/mfa — reset a staff member's two-step sign-in (lost
 * phone). They set it up again at next sign-in if their role requires it.
 * Needs Users → edit in the same facility. Platform admins can reset anyone,
 * which is how a facility's only Superadmin gets back in.
 */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authz = await requirePermission([["users", "edit"]]);
  if (authz.error) return authz.error;
  const { orgId, userId: actorId, userEmail: actorEmail, isPlatformAdmin } = authz.ctx;

  const { id } = await params;
  const targetId = parseInt(id);
  if (isNaN(targetId)) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  if (targetId === actorId) {
    return NextResponse.json({ error: "Manage your own two-step sign-in under Settings." }, { status: 400 });
  }

  const scope = isPlatformAdmin
    ? and(eq(users.id, targetId), isNull(users.deletedAt))
    : and(eq(users.id, targetId), eq(users.organisationId, orgId), isNull(users.deletedAt));
  const [updated] = await db
    .update(users)
    .set({ mfaSecret: null, mfaEnabledAt: null, updatedAt: new Date() })
    .where(scope)
    .returning({ id: users.id, email: users.email, organisationId: users.organisationId });
  if (!updated) return NextResponse.json({ error: "User not found" }, { status: 404 });

  void logAudit({
    organisationId: updated.organisationId,
    userId: actorId,
    userEmail: actorEmail,
    action: "mfa.reset",
    entityType: "user",
    entityId: updated.id,
    details: { targetEmail: updated.email },
  });
  return NextResponse.json({ reset: true });
}
