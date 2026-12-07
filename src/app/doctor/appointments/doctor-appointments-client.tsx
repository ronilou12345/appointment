"use client"

import * as React from "react"
import { DataTable } from "@/components/data-table"
import { PrintAppointmentsButton } from "@/app/admin/all-appointments/print-appointments"
import { CalendarDays, CheckCircle2, Clock3, Stethoscope, XCircle } from "lucide-react"
import { columns, type DoctorAppointmentRow, toPrintAppointment } from "./columns"

const APPOINTMENT_STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"] as const
const STATUS_CARDS = [
  {
    status: null,
    label: "My Appointments",
    icon: CalendarDays,
    activeStyle: "border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/30",
    iconStyle: "bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300",
    chartStyle: "text-sky-500",
  },
  {
    status: "Pending",
    label: "Pending",
    icon: Clock3,
    activeStyle: "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30",
    iconStyle: "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300",
    chartStyle: "text-amber-500",
  },
  {
    status: "Confirmed",
    label: "Confirmed",
    icon: CalendarDays,
    activeStyle: "border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30",
    iconStyle: "bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300",
    chartStyle: "text-blue-500",
  },
  {
    status: "Completed",
    label: "Completed",
    icon: CheckCircle2,
    activeStyle: "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30",
    iconStyle: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300",
    chartStyle: "text-emerald-500",
  },
  {
    status: "Cancelled",
    label: "Cancelled",
    icon: XCircle,
    activeStyle: "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30",
    iconStyle: "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300",
    chartStyle: "text-rose-500",
  },
] as const

type DailyAppointmentCount = { date: string; count: number }

function getDailyAppointmentCounts(appointments: DoctorAppointmentRow[]): DailyAppointmentCount[] {
  const countsByDate = new Map<string, number>()

  appointments.forEach(({ date }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return
    countsByDate.set(date, (countsByDate.get(date) ?? 0) + 1)
  })

  return Array.from(countsByDate, ([date, count]) => ({ date, count }))
    .sort((left, right) => left.date.localeCompare(right.date))
}

function StatusLineChart({
  data,
  label,
  className,
}: {
  data: DailyAppointmentCount[]
  label: string
  className: string
}) {
  const maximum = Math.max(1, ...data.map(({ count }) => count))
  const firstDate = data.length ? new Date(`${data[0].date}T00:00:00Z`).getTime() : 0
  const lastDate = data.length ? new Date(`${data[data.length - 1].date}T00:00:00Z`).getTime() : 0
  const dateRange = lastDate - firstDate
  const points = data.map(({ date, count }) => ({
    x: dateRange === 0
      ? 26
      : 3 + ((new Date(`${date}T00:00:00Z`).getTime() - firstDate) / dateRange) * 46,
    y: 22 - (count / maximum) * 17,
  }))
  const line = points.map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`).join(" ")
  const chartDescription = data.length ? data.map(({ count }) => count).join(", ") : "no data"

  return (
    <svg
      viewBox="0 0 52 26"
      className={`h-7 w-12 shrink-0 ${className}`}
      role="img"
      aria-label={`${label} daily appointment counts: ${chartDescription}`}
    >
      <path d="M 1 23 H 51" fill="none" stroke="currentColor" strokeOpacity="0.18" />
      {points.length > 1 && (
        <path d={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {points.map(({ x, y }, index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r="1.5"
          fill="currentColor"
        />
      ))}
    </svg>
  )
}

export function DoctorAppointmentsClient({ appointments }: { appointments: DoctorAppointmentRow[] }) {
  const [selectedAppointments, setSelectedAppointments] = React.useState<DoctorAppointmentRow[]>([])
  const [statusFilter, setStatusFilter] = React.useState<(typeof APPOINTMENT_STATUSES)[number] | null>(null)

  const statusCounts = React.useMemo(() => {
    const counts: Record<(typeof APPOINTMENT_STATUSES)[number], number> = {
      Pending: 0,
      Confirmed: 0,
      Completed: 0,
      Cancelled: 0,
    }

    appointments.forEach((appointment) => {
      const matchingStatus = APPOINTMENT_STATUSES.find(
        (status) => appointment.status.trim().toLowerCase() === status.toLowerCase(),
      )
      if (matchingStatus) counts[matchingStatus] += 1
    })

    return counts
  }, [appointments])
  const filteredAppointments = React.useMemo(
    () => statusFilter
      ? appointments.filter((appointment) => appointment.status.trim().toLowerCase() === statusFilter.toLowerCase())
      : appointments,
    [appointments, statusFilter],
  )
  const appointmentCharts = React.useMemo(() => ({
    all: getDailyAppointmentCounts(appointments),
    Pending: getDailyAppointmentCounts(appointments.filter(
      (appointment) => appointment.status.trim().toLowerCase() === "pending",
    )),
    Confirmed: getDailyAppointmentCounts(appointments.filter(
      (appointment) => appointment.status.trim().toLowerCase() === "confirmed",
    )),
    Completed: getDailyAppointmentCounts(appointments.filter(
      (appointment) => appointment.status.trim().toLowerCase() === "completed",
    )),
    Cancelled: getDailyAppointmentCounts(appointments.filter(
      (appointment) => appointment.status.trim().toLowerCase() === "cancelled",
    )),
  }), [appointments])

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">My Appointments</h1>
          <p className="mt-2 text-muted-foreground">View patients and open their records to add notes, prescriptions, and next follow-up details.</p>
        </div>
        <PrintAppointmentsButton selectedAppointments={selectedAppointments.map(toPrintAppointment)} />
      </div>

      <div className="mb-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        {STATUS_CARDS.map((card) => {
          const Icon = card.icon
          const isActive = statusFilter === card.status
          const count = card.status ? statusCounts[card.status] : appointments.length
          const chartData = card.status ? appointmentCharts[card.status] : appointmentCharts.all
          return (
            <button
              key={card.label}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                setSelectedAppointments([])
                setStatusFilter((current) => current === card.status ? null : card.status)
              }}
              className={`group flex min-h-20 items-center gap-2 rounded-xl border p-2.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive
                  ? `${card.activeStyle} ring-2 ring-primary/20`
                  : "border-border bg-card hover:border-primary/50"
              }`}
            >
              <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg ${card.iconStyle}`}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-medium leading-tight text-muted-foreground">{card.label}</span>
                <span className="mt-1 block text-xl font-semibold leading-none text-foreground">{count}</span>
              </span>
              <StatusLineChart data={chartData} label={card.label} className={card.chartStyle} />
            </button>
          )
        })}
        <div className="flex min-h-20 items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-2.5 shadow-sm dark:border-rose-800 dark:bg-rose-950/30">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300">
            <Stethoscope className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-medium leading-tight text-muted-foreground">Field to Visit</span>
            <span className="mt-1 block text-xl font-semibold leading-none text-foreground">0</span>
          </span>
          <StatusLineChart data={[]} label="Field to Visit" className="text-rose-500" />
        </div>
      </div>

      <DataTable
        key={statusFilter ?? "all"}
        columns={columns}
        data={filteredAppointments}
        getRowId={(row) => row.id}
        onSelectedRowsChange={setSelectedAppointments}
      />
    </>
  )
}
