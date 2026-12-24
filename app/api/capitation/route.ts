import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/authz";
import { getCapitationReport, MONTH_RE } from "@/lib/billing/capitation";

// GET /api/capitation?from=YYYY-MM&to=YYYY-MM&hmoId= — capitation payments,
// and how they compare with the value of care given to registered enrollees.
export async function GET(request: NextRequest) {
  try {
    const authz = await requirePermission([["finance", "view"]]);
    if (authz.error) return authz.error;

    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from") ?? "";
    const to = searchParams.get("to") ?? "";
    if (!MONTH_RE.test(from) || !MONTH_RE.test(to) || from > to) {
      return NextResponse.json({ error: "Select a valid range of months" }, { status: 400 });
    }
    const hmoId = searchParams.get("hmoId") ? Number(searchParams.get("hmoId")) : undefined;
    if (hmoId !== undefined && !Number.isInteger(hmoId)) return NextResponse.json({ error: "Invalid HMO" }, { status: 400 });

    return NextResponse.json(await getCapitationReport(db, authz.ctx.orgId, { from, to, hmoId }), { status: 200 });
  } catch (error) {
    console.error("Error fetching capitation:", error);
    return NextResponse.json({ error: "Failed to fetch capitation" }, { status: 500 });
  }
}
