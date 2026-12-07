import { NextRequest, NextResponse } from "next/server"
import prisma from "@/lib/prisma"
import { ensureInventoryMilligramColumns } from "@/lib/inventory"
import { ensureInventoryStockMovementTable } from "@/lib/inventory-stock"
import { logCurrentUserActivity } from "@/lib/activity-log"
import { getSession } from "@/lib/auth-utils"

function parseMedicinePayload(body: Record<string, unknown>) {
  const recordType = String(body.recordType ?? "medicine").trim()
  const productName = String(body.productName ?? "").trim()
  const medicineName = String(body.medicineName ?? "").trim()
  const category = String(body.category ?? "").trim()
  const quantity = String(body.quantity ?? "").trim()
  const productUnitType = String(body.productUnitType ?? "pieces").trim()
  const pieces = Number.parseInt(String(body.pieces ?? "0"), 10) || 0
  const productExpirationDate = body.productExpirationDate ? new Date(String(body.productExpirationDate)) : null
  const expiryDate = body.expiryDate ? new Date(String(body.expiryDate)) : null
  const retailPrice = Number(body.retailPrice ?? body.unitPrice ?? body.price ?? 0) || 0
  const milligramValue = body.milligram == null || String(body.milligram).trim() === "" ? null : String(body.milligram).trim()
  const status = String(body.status ?? "In Stock").trim()
  const medicineImage = body.medicineImage ? String(body.medicineImage).trim() : null

  return {
    recordType,
    productName,
    medicineName,
    category,
    quantity,
    productUnitType,
    pieces,
    productExpirationDate,
    expiryDate,
    retailPrice,
    milligram: milligramValue,
    status,
    medicineImage,
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = parseMedicinePayload(body)

    await ensureInventoryMilligramColumns()
    await ensureInventoryStockMovementTable()
    const recordedBy = (await getSession())?.name?.trim().slice(0, 150) || null

    if (payload.recordType === "product") {
      if (!payload.productName) {
        return NextResponse.json({ success: false, error: "Product name is required" }, { status: 400 })
      }

      const created = await prisma.$transaction(async (tx) => {
        const insertedProducts = await tx.$queryRaw<Array<{ product_id: bigint }>>`
          INSERT INTO "public"."products" ("product_name", "quantity", "unit_type", "expiration_date", "retail_price", "milligram")
          VALUES (${payload.productName}, ${payload.pieces}, ${payload.productUnitType}, ${payload.productExpirationDate}, ${payload.retailPrice}, ${payload.milligram})
          RETURNING "product_id"
        `

        if (payload.pieces > 0) {
          await tx.$executeRaw`
            INSERT INTO public.inventory_stock_movement
              (record_type, record_id, movement_type, quantity, balance_after, remarks, recorded_by)
            VALUES ('product', ${insertedProducts[0].product_id}, 'stock-in', ${payload.pieces}, ${payload.pieces}, 'Opening stock', ${recordedBy})
          `
        }
        return insertedProducts[0]
      })

      await logCurrentUserActivity(
        payload.pieces > 0 ? "Stock In" : "Added product",
        payload.pieces > 0
          ? `Added ${payload.pieces} ${payload.productUnitType} of ${payload.productName} to stock (opening stock).`
          : `${payload.productName} added with no opening stock.`,
        { type: "product", id: String(created.product_id) },
      )
      return NextResponse.json({ success: true })
    }

    if (!payload.medicineName || !(payload.expiryDate instanceof Date) || Number.isNaN(payload.expiryDate.getTime())) {
      return NextResponse.json({ success: false, error: "Missing required fields" }, { status: 400 })
    }
    const expiryDate = payload.expiryDate

    const created = await prisma.$transaction(async (tx) => {
      const medicine = await tx.medicine_inventory.create({
        data: {
          medicine_name: payload.medicineName,
          category: payload.category,
          quantity: payload.quantity,
          pieces: payload.pieces,
          expiry_date: expiryDate,
          unit_price: payload.retailPrice,
          milligram: payload.milligram,
          supplier: "",
          status: payload.status,
          medicine_image: payload.medicineImage,
        },
      })

      if (payload.pieces > 0) {
        await tx.$executeRaw`
          INSERT INTO public.inventory_stock_movement
            (record_type, record_id, movement_type, quantity, balance_after, remarks, recorded_by)
          VALUES ('medicine', ${medicine.medicine_id}, 'stock-in', ${payload.pieces}, ${payload.pieces}, 'Opening stock', ${recordedBy})
        `
      }

      return medicine
    })

    await logCurrentUserActivity(
      payload.pieces > 0 ? "Stock In" : "Added medicine",
      payload.pieces > 0
        ? `Added ${payload.pieces} pieces of ${payload.medicineName} to stock (opening stock).`
        : `${payload.medicineName} added with no opening stock.`,
      { type: "medicine", id: created.medicine_id },
    )

    return NextResponse.json({ success: true, medicine: created })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = parseMedicinePayload(body)

    await ensureInventoryMilligramColumns()
    await ensureInventoryStockMovementTable()
    const recordedBy = (await getSession())?.name?.trim().slice(0, 150) || null

    if (payload.recordType === "product") {
      const productId = Number(String(body.id ?? "").replace(/^product-/, ""))
      if (!productId || !payload.productName || !["pieces", "box"].includes(payload.productUnitType)) {
        return NextResponse.json({ success: false, error: "Product details are invalid" }, { status: 400 })
      }

      const expirationDate = payload.productExpirationDate
      const updated = await prisma.$transaction(async (tx) => {
        const current = await tx.$queryRaw<Array<{ quantity: number }>>`
          SELECT "quantity" FROM "public"."products" WHERE "product_id" = ${productId} FOR UPDATE
        `
        const rows = await tx.$queryRaw<Array<{ product_id: bigint; quantity: number }>>`
        UPDATE "public"."products"
        SET "product_name" = ${payload.productName},
            "quantity" = ${payload.pieces},
            "unit_type" = ${payload.productUnitType},
            "expiration_date" = ${expirationDate},
            "retail_price" = ${payload.retailPrice},
            "milligram" = ${payload.milligram},
            "updated_at" = now()
        WHERE "product_id" = ${productId}
        RETURNING "product_id", "quantity"
        `
        if (!rows.length) return null

        const difference = Number(rows[0].quantity) - Number(current[0]?.quantity ?? rows[0].quantity)
        if (difference !== 0) {
          await tx.$executeRaw`
            INSERT INTO public.inventory_stock_movement
              (record_type, record_id, movement_type, quantity, balance_after, remarks, recorded_by)
            VALUES ('product', ${productId}, ${difference > 0 ? "stock-in" : "stock-out"}, ${Math.abs(difference)}, ${rows[0].quantity}, 'Stock adjusted during inventory edit', ${recordedBy})
          `
        }
        return { difference }
      })
      if (!updated) {
        return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 })
      }

      const stockAction = updated.difference > 0 ? "Stock In" : updated.difference < 0 ? "Stock Out" : "Updated product"
      const stockDetails = updated.difference > 0
        ? `Added ${updated.difference} ${payload.productUnitType} of ${payload.productName} to stock (inventory adjustment).`
        : updated.difference < 0
          ? `Removed ${Math.abs(updated.difference)} ${payload.productUnitType} of ${payload.productName} from stock (inventory adjustment).`
          : payload.productName
      await logCurrentUserActivity(stockAction, stockDetails, { type: "product", id: productId })
      return NextResponse.json({ success: true })
    }

    const id = Number(body.id)

    if (!id || !payload.medicineName || !(payload.expiryDate instanceof Date) || Number.isNaN(payload.expiryDate.getTime())) {
      return NextResponse.json({ success: false, error: "Missing required fields" }, { status: 400 })
    }
    const expiryDate = payload.expiryDate

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.medicine_inventory.findUnique({
        where: { medicine_id: id },
        select: { pieces: true },
      })
      const medicine = await tx.medicine_inventory.update({
        where: { medicine_id: id },
        data: {
          medicine_name: payload.medicineName,
          category: payload.category,
          quantity: payload.quantity,
          pieces: payload.pieces,
          expiry_date: expiryDate,
          unit_price: payload.retailPrice,
          milligram: payload.milligram,
          status: payload.status,
          medicine_image: payload.medicineImage,
        },
      })
      const difference = payload.pieces - Number(current?.pieces ?? payload.pieces)
      if (current && difference !== 0) {
        await tx.$executeRaw`
          INSERT INTO public.inventory_stock_movement
            (record_type, record_id, movement_type, quantity, balance_after, remarks, recorded_by)
          VALUES ('medicine', ${id}, ${difference > 0 ? "stock-in" : "stock-out"}, ${Math.abs(difference)}, ${payload.pieces}, 'Stock adjusted during inventory edit', ${recordedBy})
        `
      }
      return { medicine, difference: current ? difference : 0 }
    })

    const stockAction = updated.difference > 0 ? "Stock In" : updated.difference < 0 ? "Stock Out" : "Updated medicine"
    const stockDetails = updated.difference > 0
      ? `Added ${updated.difference} pieces of ${payload.medicineName} to stock (inventory adjustment).`
      : updated.difference < 0
        ? `Removed ${Math.abs(updated.difference)} pieces of ${payload.medicineName} from stock (inventory adjustment).`
        : payload.medicineName
    await logCurrentUserActivity(stockAction, stockDetails, { type: "medicine", id })

    return NextResponse.json({ success: true, medicine: updated.medicine })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json()
    if (String(body.recordType ?? "") === "product") {
      const productId = Number(String(body.id ?? "").replace(/^product-/, ""))
      if (!productId) {
        return NextResponse.json({ success: false, error: "Missing product id" }, { status: 400 })
      }

      const existing = await prisma.$queryRaw<Array<{ product_name: string }>>`
        DELETE FROM "public"."products"
        WHERE "product_id" = ${productId}
        RETURNING "product_name"
      `
      if (!existing.length) {
        return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 })
      }

      await logCurrentUserActivity("Deleted product", existing[0].product_name, { type: "product", id: productId })
      return NextResponse.json({ success: true })
    }

    const id = Number(body.id)

    if (!id) {
      return NextResponse.json({ success: false, error: "Missing medicine id" }, { status: 400 })
    }

    const existing = await prisma.medicine_inventory.findUnique({
      where: { medicine_id: id },
      select: { medicine_name: true },
    })

    if (!existing) {
      return NextResponse.json({ success: false, error: "Medicine not found" }, { status: 404 })
    }

    const sales = await prisma.$queryRaw<Array<{ c: number }>>`
      SELECT COUNT(*)::int AS c FROM medicine_sales WHERE medicine_id = ${id}
    `
    const hasSales = Number(sales[0]?.c ?? 0) > 0

    if (hasSales) {
      await prisma.medicine_inventory.update({
        where: { medicine_id: id },
        data: {
          status: "Deleted",
          quantity: "",
          updated_at: new Date(),
        },
      })
    } else {
      await prisma.medicine_inventory.delete({
        where: { medicine_id: id },
      })
    }

    await logCurrentUserActivity("Deleted medicine", existing?.medicine_name, { type: "medicine", id })

    return NextResponse.json({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
