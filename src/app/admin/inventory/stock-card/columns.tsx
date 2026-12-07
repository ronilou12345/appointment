"use client"

import type { ColumnDef } from "@tanstack/react-table"

export type StockMovementRow = {
  id: string
  date: string
  transaction: "Stock-In" | "Stock-Out" | "Sale"
  quantity: number | null
  balance: number | null
  remarks: string
}

function formatTransactionDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"

  return (
    <div className="whitespace-nowrap">
      <div className="font-medium">
        {date.toLocaleDateString("en-PH", {
          timeZone: "Asia/Manila",
          month: "short",
          day: "numeric",
          year: "numeric",
        })}
      </div>
      <div className="text-xs text-muted-foreground">
        {date.toLocaleDateString("en-PH", {
          timeZone: "Asia/Manila",
          weekday: "long",
        })}
      </div>
      <div className="text-xs text-muted-foreground">
        {date.toLocaleTimeString("en-PH", {
          timeZone: "Asia/Manila",
          hour: "numeric",
          minute: "2-digit",
        })}
      </div>
    </div>
  )
}

export const stockMovementColumns: ColumnDef<StockMovementRow>[] = [
  {
    accessorKey: "date",
    header: "Transaction Date",
    cell: ({ row }) => formatTransactionDate(row.original.date),
  },
  {
    accessorKey: "transaction",
    header: "Transaction",
    cell: ({ row }) => (
      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        row.original.transaction === "Stock-In"
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          : row.original.transaction === "Sale"
            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            : "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
      }`}>
        {row.original.transaction}
      </span>
    ),
  },
  {
    accessorKey: "quantity",
    header: "Quantity",
    cell: ({ row }) => row.original.quantity == null ? "—" : <span className="font-medium">{row.original.quantity}</span>,
  },
  {
    accessorKey: "balance",
    header: "Balance",
    cell: ({ row }) => row.original.balance == null ? "—" : <span className="font-medium">{row.original.balance}</span>,
  },
  {
    accessorKey: "remarks",
    header: "Remarks",
    cell: ({ row }) => row.original.remarks || "—",
  },
]
