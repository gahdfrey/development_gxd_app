import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { capitationPayments } from "@/lib/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { requirePermission } from "@/lib/authz";
import { logAudit } from "@/lib/audit";
import { isOrgPayer, validateCapitationPayment } from "@/lib/billing/capitation";

type Params = { params: Promise<{ id: string }> };

const livePayment = (orgId: number, id: number) =>
  and(eq(capitationPayments.id, id), eq(capitationPayments.organisationId, orgId), isNull(capitationPayments.deletedAt));

// PUT /api/capitation/payments/[id] — correct a recorded payment.
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const authz = await requirePermission([["finance", "edit"]]);
    if (authz.error) return authz.error;
    const { orgId, userId, userEmail } = authz.ctx;

    const id = parseInt((await params).id);
    if (isNaN(id)) return NextResponse.json({ error: "Invalid payment ID" }, { status: 400 });
    const [before] = await db.select().from(capitationPayments).where(livePayment(orgId, id)).limit(1);
    if (!before) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    const validated = validateCapitationPayment(await request.json());
    if ("error" in validated) return NextResponse.json({ error: validated.error }, { status: 400 });
    // The payer may have been deleted since; it only has to be current if it changes.
    if (validated.value.hmoId !== before.hmoId && !(await isOrgPayer(db, orgId, validated.value.hmoId))) {
      return NextResponse.json({ error: "HMO not found" }, { status: 404 });
    }

    const [payment] = await db
      .update(capitationPayments)
      .set({ ...validated.value, updatedAt: new Date() })
      .where(livePayment(orgId, id))
      .returning();

    void logAudit({
      organisationId: orgId,
      userId,
      userEmail,
      action: "update",
      entityType: "capitation_payment",
      entityId: id,
      details: { before: { hmoId: before.hmoId, periodMonth: before.periodMonth, amountReceived: before.amountReceived }, after: validated.value },
    });
    return NextResponse.json(payment, { status: 200 });
  } catch (error) {
    console.error("Error updating capitation payment:", error);
    return NextResponse.json({ error: "Failed to update the payment" }, { status: 500 });
  }
}

// DELETE /api/capitation/payments/[id] — soft delete a payment entered by mistake.
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const authz = await requirePermission([["finance", "delete"]]);
    if (authz.error) return authz.error;
    const { orgId, userId, userEmail } = authz.ctx;

    const id = parseInt((await params).id);
    if (isNaN(id)) return NextResponse.json({ error: "Invalid payment ID" }, { status: 400 });
    const [payment] = await db
      .update(capitationPayments)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(livePayment(orgId, id))
      .returning();
    if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    void logAudit({
      organisationId: orgId,
      userId,
      userEmail,
      action: "delete",
      entityType: "capitation_payment",
      entityId: id,
      details: { hmoId: payment.hmoId, periodMonth: payment.periodMonth, amountReceived: payment.amountReceived, softDelete: true },
    });
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Error deleting capitation payment:", error);
    return NextResponse.json({ error: "Failed to delete the payment" }, { status: 500 });
  }
}
