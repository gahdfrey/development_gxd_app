import { NextRequest, NextResponse } from "next/server";
import { isTaxCode, DEFAULT_TAX_CODE } from "@/lib/billing/tax";
import { db } from "@/lib/db";
import { products, drugGenerics } from "@/lib/db/schema";
import { asc, ilike, eq, and, sql, isNull, gt, type SQL } from "drizzle-orm";
import { requireAuth, requirePermission } from "@/lib/authz";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    const authz = await requireAuth();
    if (authz.error) return authz.error;
    const orgId = authz.ctx.orgId;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const category = searchParams.get("category");
    const prescribable = searchParams.get("prescribable");
    const genericId = searchParams.get("genericId");
    const inStock = searchParams.get("inStock");

    const conditions: (SQL | undefined)[] = [eq(products.organisationId, orgId), isNull(products.deletedAt)];
    if (search) conditions.push(ilike(products.name, `%${search}%`));
    if (category && category !== "all") conditions.push(eq(products.category, category));
    if (prescribable === "true") conditions.push(eq(products.isPrescribable, true));
    if (genericId) conditions.push(eq(products.genericId, parseInt(genericId)));
    if (inStock === "true") {
      conditions.push(
        gt(sql`(${products.casesInStock} * ${products.unitsPerCase}) + ${products.looseUnitsInStock}`, 0),
      );
    }

    const rows = await db
      .select({
        id: products.id,
        name: products.name,
        description: products.description,
        category: products.category,
        isPrescribable: products.isPrescribable,
        genericId: products.genericId,
        genericName: drugGenerics.name,
        genericStrength: drugGenerics.strength,
        genericForm: drugGenerics.form,
        manufacturer: products.manufacturer,
        nafdacRegNumber: products.nafdacRegNumber,
        casesInStock: products.casesInStock,
        unitsPerCase: products.unitsPerCase,
        looseUnitsInStock: products.looseUnitsInStock,
        reorderLevel: products.reorderLevel,
        price: products.price,
        taxCode: products.taxCode,
        totalUnits: sql<number>`(${products.casesInStock} * ${products.unitsPerCase}) + ${products.looseUnitsInStock}`,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(drugGenerics, eq(products.genericId, drugGenerics.id))
      .where(and(...conditions))
      .orderBy(asc(products.name));

    return NextResponse.json(rows, { status: 200 });
  } catch (error) {
    console.error("Error fetching products:", error);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authz = await requirePermission([["products", "add"]]);
    if (authz.error) return authz.error;
    const { orgId, userId: actorId, userEmail: actorEmail } = authz.ctx;

    const body = await request.json();
    const { name, description, category, casesInStock, unitsPerCase, looseUnitsInStock, reorderLevel, price, isPrescribable, genericId, manufacturer, nafdacRegNumber, taxCode } = body;
    if (taxCode !== undefined && !isTaxCode(taxCode)) return NextResponse.json({ error: "Invalid tax code" }, { status: 400 });

    if (!name?.trim()) return NextResponse.json({ error: "Product name is required" }, { status: 400 });
    if (!unitsPerCase || unitsPerCase < 1) return NextResponse.json({ error: "Units per case must be at least 1" }, { status: 400 });
    if (price !== undefined && (isNaN(price) || price < 0)) return NextResponse.json({ error: "Price must be a positive number" }, { status: 400 });
    // An unpriced prescribable product reaches the pharmacy as ₦0.
    if (isPrescribable && !(price > 0)) return NextResponse.json({ error: "A product that doctors can prescribe needs a price. Set its price, or untick Prescribable." }, { status: 400 });

    const VALID_CATEGORIES = ["pharmacy", "laboratory", "radiology", "general"];
    if (category && !VALID_CATEGORIES.includes(category)) return NextResponse.json({ error: "Invalid category" }, { status: 400 });

    const [product] = await db
      .insert(products)
      .values({
        organisationId: orgId,
        name: name.trim(),
        description: description?.trim() || null,
        category: category ?? "general",
        isPrescribable: isPrescribable ?? false,
        genericId: genericId ?? null,
        manufacturer: manufacturer?.trim() || null,
        nafdacRegNumber: nafdacRegNumber?.trim() || null,
        casesInStock: casesInStock ?? 0,
        unitsPerCase,
        looseUnitsInStock: looseUnitsInStock ?? 0,
        reorderLevel: reorderLevel ?? 20,
        price: price ?? 0,
        taxCode: taxCode ?? DEFAULT_TAX_CODE,
      })
      .returning();

    void logAudit({
      organisationId: orgId,
      userId: actorId,
      userEmail: actorEmail,
      action: "create",
      entityType: "product",
      entityId: product.id,
      details: { name: product.name, category: product.category },
    });

    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    console.error("Error creating product:", error);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}
