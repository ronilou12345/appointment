import prisma from "@/lib/prisma"

let ensurePromise: Promise<void> | null = null

export async function ensureInventoryStockMovementTable() {
  if (ensurePromise) return ensurePromise

  ensurePromise = (async () => {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS public.inventory_stock_movement (
        movement_id BIGSERIAL PRIMARY KEY,
        record_type VARCHAR(20) NOT NULL,
        record_id BIGINT NOT NULL,
        movement_type VARCHAR(20) NOT NULL,
        quantity INTEGER NOT NULL,
        balance_after INTEGER NOT NULL,
        remarks TEXT NOT NULL DEFAULT '',
        recorded_by VARCHAR(150),
        source_type VARCHAR(30),
        source_id BIGINT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT inventory_stock_movement_record_type_check
          CHECK (record_type IN ('medicine', 'product')),
        CONSTRAINT inventory_stock_movement_movement_type_check
          CHECK (movement_type IN ('stock-in', 'stock-out'))
      )
    `)
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS inventory_stock_movement_record_idx
      ON public.inventory_stock_movement (record_type, record_id, created_at DESC)
    `)
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS inventory_stock_movement_source_idx
      ON public.inventory_stock_movement (source_type, source_id)
      WHERE source_type IS NOT NULL AND source_id IS NOT NULL
    `)
  })().catch((error) => {
    ensurePromise = null
    throw error
  })

  return ensurePromise
}
