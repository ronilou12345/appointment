import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowDown, ArrowLeft, ArrowUp, Box, FileText } from "lucide-react"
import { DataTable } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import prisma from "@/lib/prisma"
import { ensureInventoryStockMovementTable } from "@/lib/inventory-stock"
import { stockMovementColumns, type StockMovementRow } from "../../columns"

type Props = {
  params: Promise<{ type: string; id: string }>
}

type MovementQueryRow = {
  movement_id: bigint
  record_id: bigint
  movement_type: "stock-in" | "stock-out"
  quantity: number
  balance_after: number
  remarks: string
  source_type: string | null
  created_at: Date
}

type SaleQueryRow = {
  id: string
  quantity: number
  date: Date
}

export default async function StockCardPage({ params }: Props) {
  const { type, id: rawId } = await params
  const id = Number(rawId)
  if (!["medicine", "product"].includes(type) || !Number.isSafeInteger(id) || id <= 0) notFound()
  const recordType = type as "medicine" | "product"
  await ensureInventoryStockMovementTable()

  let item: {
    name: string
    category: string
    stock: number
    unit: string
    price: number
    image: string | null
  } | null
  let legacySales: SaleQueryRow[]
  let movements: MovementQueryRow[]
  let groupedMedicineCount = 1

  if (recordType === "medicine") {
    const medicine = await prisma.medicine_inventory.findUnique({
      where: { medicine_id: id },
      select: {
        medicine_name: true,
        category: true,
        pieces: true,
        unit_price: true,
        medicine_image: true,
        status: true,
      },
    })
    if (!medicine || medicine.status.toLowerCase() === "deleted") notFound()

    const stockGroups = await prisma.$queryRaw<Array<{ total_stock: number; medicine_count: number }>>`
      SELECT
        COALESCE(SUM(CASE WHEN lower(status) <> 'deleted' THEN COALESCE(pieces, 0) ELSE 0 END), 0)::int AS total_stock,
        COUNT(*) FILTER (WHERE lower(status) <> 'deleted')::int AS medicine_count
      FROM public.medicine_inventory
      WHERE lower(trim(medicine_name)) = lower(trim(${medicine.medicine_name}))
    `
    groupedMedicineCount = Number(stockGroups[0]?.medicine_count ?? 1)
    item = {
      name: medicine.medicine_name,
      category: medicine.category,
      stock: Number(stockGroups[0]?.total_stock ?? 0),
      unit: "pieces",
      price: Number(medicine.unit_price),
      image: medicine.medicine_image,
    }

    legacySales = await prisma.$queryRaw<SaleQueryRow[]>`
      SELECT s.sale_id::text AS id, s.quantity_sold AS quantity, s.sale_date AS date
      FROM public.medicine_sales s
      INNER JOIN public.medicine_inventory i ON i.medicine_id = s.medicine_id
      WHERE lower(trim(i.medicine_name)) = lower(trim(${medicine.medicine_name}))
        AND NOT EXISTS (
          SELECT 1 FROM public.inventory_stock_movement m
          WHERE m.source_type = 'medicine_sale' AND m.source_id = s.sale_id
        )
    `

    movements = await prisma.$queryRaw<MovementQueryRow[]>`
      SELECT m.movement_id, m.record_id, m.movement_type, m.quantity, m.balance_after, m.remarks, m.source_type, m.created_at
      FROM public.inventory_stock_movement m
      INNER JOIN public.medicine_inventory i ON i.medicine_id = m.record_id
      WHERE m.record_type = 'medicine'
        AND lower(trim(i.medicine_name)) = lower(trim(${medicine.medicine_name}))
      ORDER BY m.created_at DESC, m.movement_id DESC
    `
  } else {
    const products = await prisma.$queryRaw<Array<{
      product_id: bigint
      product_name: string
      quantity: number
      unit_type: string
      retail_price: unknown
    }>>`
      SELECT product_name, quantity, unit_type, retail_price
      FROM public.products
      WHERE product_id = ${id}
    `
    const product = products[0]
    if (!product) notFound()
    item = {
      name: product.product_name,
      category: "Product",
      stock: Number(product.quantity),
      unit: product.unit_type,
      price: Number(product.retail_price),
      image: null,
    }

    legacySales = await prisma.$queryRaw<SaleQueryRow[]>`
      SELECT ps.product_sale_id::text AS id, ps.quantity_sold AS quantity, ps.sale_date AS date
      FROM public.product_sales ps
      WHERE ps.product_id = ${id}
        AND NOT EXISTS (
          SELECT 1 FROM public.inventory_stock_movement m
          WHERE m.source_type = 'product_sale' AND m.source_id = ps.product_sale_id
        )
    `

    movements = await prisma.$queryRaw<MovementQueryRow[]>`
      SELECT movement_id, record_id, movement_type, quantity, balance_after, remarks, source_type, created_at
      FROM public.inventory_stock_movement
      WHERE record_type = 'product' AND record_id = ${id}
      ORDER BY created_at DESC, movement_id DESC
    `
  }

  const rows: StockMovementRow[] = [
    ...movements.map((movement) => ({
      id: String(movement.movement_id),
      date: movement.created_at.toISOString(),
      transaction: movement.movement_type === "stock-in"
        ? "Stock-In" as const
        : movement.source_type === "medicine_sale" || movement.source_type === "product_sale"
          ? "Sale" as const
          : "Stock-Out" as const,
      quantity: Number(movement.quantity),
      balance: recordType === "medicine" && groupedMedicineCount > 1
        ? null
        : Number(movement.balance_after),
      remarks: movement.remarks,
    })),
    ...legacySales.map((sale) => ({
      id: `legacy-sale-${sale.id}`,
      date: sale.date.toISOString(),
      transaction: "Sale" as const,
      quantity: Number(sale.quantity),
      balance: null,
      remarks: "Patient purchase",
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const stockIn = movements
    .filter((movement) => movement.movement_type === "stock-in")
    .reduce((sum, movement) => sum + Number(movement.quantity), 0)
  const stockOut = movements
    .filter((movement) => movement.movement_type === "stock-out")
    .reduce((sum, movement) => sum + Number(movement.quantity), 0)
    + legacySales.reduce((sum, sale) => sum + Number(sale.quantity), 0)

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
          <FileText className="size-8 text-primary" />
          Stock Card
        </h1>
        <Button asChild variant="outline">
          <Link href="/admin/inventory"><ArrowLeft className="mr-2 size-4" />Back to Inventory</Link>
        </Button>
      </header>

      <section className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <div className="flex items-center gap-5 rounded-xl border border-border bg-card p-5">
          {item.image ? (
            // Inventory image URLs can point to uploaded files outside Next's image configuration.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.image} alt="" className="size-20 rounded-lg object-cover" />
          ) : (
            <div className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Box className="size-10" />
            </div>
          )}
          <div className="min-w-0 space-y-1">
            <h2 className="truncate text-xl font-bold">{item.name}</h2>
            <p className="text-sm text-muted-foreground">Category: {item.category || "—"}</p>
            <p className="text-sm text-muted-foreground">Unit price: ₱{item.price.toFixed(2)}</p>
            <p className="text-sm font-medium">Current Stock: {item.stock} {item.unit}</p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-3 text-lg font-bold">Stock Summary</h2>
          <div className="space-y-3 text-sm">
            <p className="flex items-center gap-3"><ArrowUp className="size-5 text-emerald-600" />Recorded Stock-In: <strong>{stockIn}</strong></p>
            <p className="flex items-center gap-3"><ArrowDown className="size-5 text-rose-600" />Stock-Out (including sales): <strong>{stockOut}</strong></p>
            <p className="flex items-center gap-3"><Box className="size-5 text-primary" />Current Balance: <strong>{item.stock}</strong></p>
          </div>
        </div>
      </section>

      <p className="text-sm text-muted-foreground">
        {recordType === "medicine" && groupedMedicineCount > 1
          ? `This stock card combines ${groupedMedicineCount} active inventory entries with the same medicine name.`
          : ""}
        {legacySales.length > 0
          ? " Existing sales are included; historical balances are unavailable for older sales and are shown as —."
          : " Recorded stock movement totals include transactions captured by the stock card."}
      </p>

      <DataTable columns={stockMovementColumns} data={rows} showRowControls={false} />
    </main>
  )
}
