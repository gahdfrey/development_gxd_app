import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { capitationPayments } from "@/lib/db/schema";
import { requirePermission } from "@/lib/authz";
import { logAudit } from "@/lib/audit";
import { isOrgPayer, validateCapitationPayment } from "@/lib/billing/capitation";

// POST /api/capitation/payments — record a capitation payment from a payer.
export async function POST(request: NextRequest) {
  try {
    const authz = await requirePermission([["finance", "add"], ["finance", "edit"]]);
    if (authz.error) return authz.error;
    const { orgId, userId, userEmail } = authz.ctx;

    const validated = validateCapitationPayment(await request.json());
    if ("error" in validated) return NextResponse.json({ error: validated.error }, { status: 400 });
    if (!(await isOrgPayer(db, orgId, validated.value.hmoId))) return NextResponse.json({ error: "HMO not found" }, { status: 404 });

    const [payment] = await db
      .insert(capitationPayments)
      .values({ ...validated.value, organisationId: orgId, createdBy: userId })
      .returning();

    void logAudit({
      organisationId: orgId,
      userId,
      userEmail,
      action: "create",
      entityType: "capitation_payment",
      entityId: payment.id,
      details: validated.value,
    });
    return NextResponse.json(payment, { status: 201 });
  } catch (error) {
    console.error("Error recording capitation payment:", error);
    return NextResponse.json({ error: "Failed to record the payment" }, { status: 500 });
  }
}
