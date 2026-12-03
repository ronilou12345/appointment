"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ColumnDef } from "@tanstack/react-table"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Calendar } from "@/components/ui/calendar"
import { Label } from "@/components/ui/label"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Textarea } from "@/components/ui/textarea"
import { Check, CheckCircle2, Eye, Facebook, Mail, MoreHorizontal, PenLine, Printer, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { formatAppointmentTime } from "@/app/client/appointments/status"
import { printSingleAppointment } from "@/app/admin/all-appointments/print-appointments"
import type { AppointmentRow } from "@/app/admin/all-appointments/columns"
import { WalkInRecordDialogs, type WalkInRecordEditorData } from "@/components/walk-in-record-dialogs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const CLINIC_DETAILS = {
  name: "C2M Family Clinic",
  tagline: "Doctor ng Bawat Pamilyang Pilipino",
  address: "Poblacion, Sinacaban, Misamis Occidental, Philippines",
  email: "c2mfamilyclinicpharmacy@gmail.com",
  facebookName: "c2mfamilyclinic&pharmacy",
  facebookUrl: "https://www.facebook.com/profile.php?id=61590264128141",
  logo: "/logo1.jpg",
}

function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function formatDateValue(value: string | null | undefined) {
  if (!value) return "—"

  const parsed = new Date(`${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return value

  return parsed.toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  })
}

export type DoctorAppointmentRow = {
  id: string
  patientId: string
  patientName: string
  patientEmail?: string
  patientAddress?: string
  patientAvatar?: string | null
  patientAge: string
  patientGender: string
  doctorId: string
  doctorName: string
  doctorSignature?: string | null
  doctorLicenseNumber?: string | null
  sessionId?: string
  specialty: string
  date: string
  time: string
  timeValue?: string
  status: string
  reasonForVisit?: string
  relationship?: string
  contactNumber?: string
  symptoms?: string
  durationOfSymptoms?: string
  painLevel?: string
  additionalNotes?: string
  heartRate?: string
  bodyTemperature?: string
  weight?: string
  bloodSugar?: string
  chiefComplaints?: string
  physicalExamination?: string
  diagnosis?: string
  prescription?: string
  nextFollowUp?: string
}

export function toPrintAppointment(row: DoctorAppointmentRow): AppointmentRow {
  return {
    id: row.id,
    patientId: row.patientId,
    patientName: row.patientName,
    patientEmail: row.patientEmail ?? "",
    patientAvatar: row.patientAvatar ?? "",
    doctorName: row.doctorName,
    date: row.date,
    time: row.time,
    status: row.status,
    reasonForVisit: row.reasonForVisit ?? "—",
    appointmentType: row.specialty,
    relationship: row.relationship ?? "—",
    age: row.patientAge,
    gender: row.patientGender,
    contactNumber: row.contactNumber ?? "—",
    symptoms: row.symptoms ?? "No symptoms recorded.",
    durationOfSymptoms: row.durationOfSymptoms ?? "—",
    painLevel: row.painLevel ?? "—",
    additionalNotes: row.additionalNotes ?? "No additional notes.",
    heartRate: row.heartRate ?? "—",
    bodyTemperature: row.bodyTemperature ?? "—",
    weight: row.weight ?? "—",
    bloodSugar: row.bloodSugar ?? "—",
    chiefComplaints: row.chiefComplaints ?? "No chief complaints recorded.",
    physicalExamination: row.physicalExamination ?? "No physical examination recorded.",
    diagnosis: row.diagnosis ?? "No diagnosis recorded.",
    prescription: row.prescription ?? "No prescription recorded.",
    nextFollowUp: row.nextFollowUp ?? "—",
  }
}

type SessionOption = {
  id: string
  doctorId: string
  date: string
  startTime: string
  endTime: string
  slots: number
  status: string
}

function todayIso() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function toIsoDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function parseIsoDate(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

function parseTimeToMinutes(value: string) {
  const match = String(value ?? "").trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

function buildTimeSlots(startTime: string, endTime: string, stepMinutes = 30) {
  const start = parseTimeToMinutes(startTime)
  const end = parseTimeToMinutes(endTime)
  if (start === null || end === null || end <= start) return []

  const slots: string[] = []
  for (let minutes = start; minutes < end; minutes += stepMinutes) {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    slots.push(`${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`)
  }
  return slots
}
function isSlotInFuture(isoDate: string, time: string) {
  const [year, month, day] = isoDate.split("-").map(Number)
  const [hours, minutes] = time.split(":").map(Number)
  if (!year || !month || !day || Number.isNaN(hours) || Number.isNaN(minutes)) return false
  return new Date(year, month - 1, day, hours, minutes, 0).getTime() > Date.now()
}

function isActiveSession(session: SessionOption) {
  const status = String(session.status ?? "Active").trim().toLowerCase()
  return status !== "inactive" && status !== "cancelled"
}

export function DoctorAppointmentActionsCell({
  appointment,
  walkInMode = false,
  walkInRecord,
}: {
  appointment: DoctorAppointmentRow
  walkInMode?: boolean
  walkInRecord?: WalkInRecordEditorData
}) {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [walkInEditOpen, setWalkInEditOpen] = useState(false)
  const [walkInDeleteOpen, setWalkInDeleteOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [labDialogOpen, setLabDialogOpen] = useState(false)
  const [prescriptionDialogOpen, setPrescriptionDialogOpen] = useState(false)
  const [prescriptionText, setPrescriptionText] = useState("")
  const [selectedLabTests, setSelectedLabTests] = useState<Record<string, boolean>>({})
  const [labTextFields, setLabTextFields] = useState<Record<string, string>>({})
  const [cancelReason, setCancelReason] = useState("")
  const [sessions, setSessions] = useState<SessionOption[]>([])
  const [loadingSessions, setLoadingSessions] = useState(false)
  const [sessionError, setSessionError] = useState("")
  const [selectedDate, setSelectedDate] = useState("")
  const [selectedSessionId, setSelectedSessionId] = useState("")
  const [selectedTime, setSelectedTime] = useState("")
  const [bookedTimes, setBookedTimes] = useState<string[]>([])
  const [loadingBookedTimes, setLoadingBookedTimes] = useState(false)
  const [error, setError] = useState("")
  const [loadingAction, setLoadingAction] = useState<"" | "Confirm" | "Complete" | "Cancel" | "Reschedule" | "FailedToVisit">("")

  const statusValue = appointment.status.toLowerCase()
  const isAwaitingCancellation = statusValue === "awaiting cancellation" || statusValue === "cancel requested"
  const isTerminalStatus = ["completed", "cancelled", "canceled", "failed to visit"].includes(statusValue)
  const scheduledAt = appointment.date && appointment.timeValue
    ? new Date(`${appointment.date}T${appointment.timeValue}:00`)
    : null
  const canMarkFailedToVisit =
    statusValue === "confirmed" &&
    scheduledAt !== null &&
    !Number.isNaN(scheduledAt.getTime()) &&
    scheduledAt.getTime() <= Date.now()
  const canConfirm = !isAwaitingCancellation && statusValue !== "confirmed" && !isTerminalStatus
  const canComplete = statusValue !== "pending" && !isAwaitingCancellation && !isTerminalStatus
  const canCancel = statusValue !== "confirmed" && !isTerminalStatus
  const relationship = String(appointment.relationship ?? "").trim()
  const isSomeoneElseAppointment = relationship.toLowerCase().startsWith("someone else")
  const actualPatientName = isSomeoneElseAppointment
    ? relationship.split("—").slice(1).join("—").trim()
    : ""
  const labPatientName = isSomeoneElseAppointment && actualPatientName
    ? actualPatientName
    : appointment.patientName || "Patient"

  const renderLabCheckbox = (id: string, label: string) => {
    const checked = Boolean(selectedLabTests[id])
    return (
      <button
        key={id}
        type="button"
        aria-pressed={checked}
        onClick={() => setSelectedLabTests((current) => ({ ...current, [id]: !current[id] }))}
        className="inline-flex min-h-5 items-start gap-1 text-left text-slate-900"
      >
        <span aria-hidden className="inline-flex h-4 w-4 shrink-0 items-center justify-center border border-black bg-white text-[13px] font-bold leading-none text-black">
          {checked ? "✓" : ""}
        </span>
        <span className="whitespace-pre-line">{label}</span>
      </button>
    )
  }

  const getLabTextFieldValue = (id: string) =>
    labTextFields[id] ?? (id === "license-number" ? appointment.doctorLicenseNumber ?? "" : "")

  const renderLabTextField = (id: string, className = "min-w-40") => (
    <input
      aria-label={id}
      value={getLabTextFieldValue(id)}
      onChange={(event) => setLabTextFields((current) => ({ ...current, [id]: event.target.value }))}
      className={`h-5 border-0 border-b border-slate-500 bg-transparent px-0 text-[11px] text-slate-900 outline-none focus:border-slate-900 focus:ring-0 ${className}`}
    />
  )

  const resetCancelForm = () => {
    setCancelReason("")
    setSelectedDate("")
    setSelectedSessionId("")
    setSelectedTime("")
    setBookedTimes([])
    setError("")
    setSessionError("")
  }

  useEffect(() => {
    if (!drawerOpen) return

    let cancelled = false
    resetCancelForm()

    const loadSessions = async () => {
      setLoadingSessions(true)
      try {
        const response = await fetch("/api/sessions?mine=true")
        const result = await response.json()
        if (!response.ok || !result.success) {
          throw new Error(result.error || "Unable to load your available times")
        }
        if (!cancelled) {
          setSessions(Array.isArray(result.sessions) ? result.sessions : [])
          setSessionError("")
        }
      } catch (err) {
        if (!cancelled) {
          setSessions([])
          setSessionError(err instanceof Error ? err.message : "Unable to load your available times")
        }
      } finally {
        if (!cancelled) setLoadingSessions(false)
      }
    }

    void loadSessions()
    return () => {
      cancelled = true
    }
      }, [drawerOpen])

  const doctorSessions = useMemo(
    () => sessions.filter((session) => String(session.doctorId) === String(appointment.doctorId) && isActiveSession(session)),
    [appointment.doctorId, sessions],
  )

  const availableSessions = useMemo(() => {
    const today = todayIso()

    return doctorSessions
      .filter((session) => {
        if (session.date < today) return false
        if (session.id === appointment.sessionId) return true
        return Number(session.slots ?? 0) > 0
      })
      .sort((left, right) => {
        const dateCompare = left.date.localeCompare(right.date)
        if (dateCompare !== 0) return dateCompare
        return left.startTime.localeCompare(right.startTime)
      })
  }, [appointment.sessionId, doctorSessions])

  const getDateIndicator = (isoDate: string): "available" | "unavailable" | null => {
    const daySessions = doctorSessions.filter((session) => session.date === isoDate)
    if (!daySessions.length) return null

    const hasOpenSlot = daySessions.some((session) => {
      if (Number(session.slots ?? 0) <= 0 && session.id !== appointment.sessionId) return false
      return buildTimeSlots(session.startTime, session.endTime).some((slot) => isSlotInFuture(isoDate, slot))
    })

    return hasOpenSlot ? "available" : "unavailable"
  }

  const selectedDateSessions = useMemo(
    () => availableSessions.filter((session) => session.date === selectedDate),
    [availableSessions, selectedDate],
  )

  const selectedDateTimeSlots = useMemo(() => {
    const slots = new Map<string, SessionOption>()
    for (const session of selectedDateSessions) {
      for (const slot of buildTimeSlots(session.startTime, session.endTime)) {
        if (!slots.has(slot) || Number(session.slots ?? 0) > 0) {
          slots.set(slot, session)
        }
      }
    }

    for (const bookedTime of bookedTimes) {
      const selectedSession = selectedDateSessions.find((session) => session.id === appointment.sessionId) ?? selectedDateSessions[0]
      if (!selectedSession) continue
      if (!slots.has(bookedTime)) {
        slots.set(bookedTime, selectedSession)
      }
    }

    return Array.from(slots.entries()).sort(([left], [right]) => (parseTimeToMinutes(left) ?? 0) - (parseTimeToMinutes(right) ?? 0))
  }, [appointment.sessionId, bookedTimes, selectedDateSessions])

  const selectedCalendarDate = selectedDate ? parseIsoDate(selectedDate) : null
  const bookedTimeSet = useMemo(() => new Set(bookedTimes), [bookedTimes])

  useEffect(() => {
    if (!drawerOpen || !appointment.doctorId || !selectedDate) {
      setBookedTimes([])
      return
    }

    let cancelled = false

    const loadBookedTimes = async () => {
      setLoadingBookedTimes(true)
      try {
        const params = new URLSearchParams({
          doctorId: appointment.doctorId,
          date: selectedDate,
          excludeAppointmentId: appointment.id,
        })
        const response = await fetch(`/api/appointments?${params.toString()}`)
        const result = await response.json()
        if (!response.ok || !result.success) {
          throw new Error(result.error || "Unable to check booked times")
        }
        if (!cancelled) {
          setBookedTimes(Array.isArray(result.bookedTimes) ? result.bookedTimes : [])
        }
      } catch {
        if (!cancelled) setBookedTimes([])
      } finally {
        if (!cancelled) setLoadingBookedTimes(false)
      }
    }

    void loadBookedTimes()
    return () => {
      cancelled = true
    }
  }, [appointment.doctorId, appointment.id, drawerOpen, selectedDate])

  const submitAction = async (action: "Confirm" | "Complete" | "Cancel" | "FailedToVisit", reason?: string) => {
    setLoadingAction(action)

    try {
      const response = await fetch("/api/appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: Number(appointment.id),
          action,
          ...(reason ? { reasonCancel: reason } : {}),
        }),
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to update appointment status")
      }

      const statusLabel = action === "Confirm"
        ? "confirmed"
        : action === "Complete"
          ? "completed"
          : action === "FailedToVisit"
            ? "marked as failed to visit"
            : "cancelled"
      const notificationMessage = result.emailSent && result.smsSent
        ? `${appointment.patientName} has been notified via email and SMS.`
        : result.emailSent
          ? `${appointment.patientName} has been emailed.`
          : result.smsSent
            ? `${appointment.patientName} has been notified via SMS.`
            : ""
      toast.success(
        action === "FailedToVisit"
          ? `Appointment marked as failed to visit.`
          : action === "Cancel"
          ? `Cancellation approved.${notificationMessage ? ` ${notificationMessage}` : ""}`
          : action === "Confirm" && notificationMessage
            ? `Appointment confirmed. ${notificationMessage}`
            : action === "Complete" && notificationMessage
              ? `Appointment completed. ${notificationMessage}`
            : `Appointment ${statusLabel}.${notificationMessage ? ` ${notificationMessage}` : ""}`
      )

      router.refresh()
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setLoadingAction("")
    }
  }

  const handleAction = async (action: "Confirm" | "Complete" | "Cancel" | "FailedToVisit") => {
    setMenuOpen(false)

    if (action === "Cancel") {
      if (isAwaitingCancellation) {
        await submitAction("Cancel")
        return
      }

      setDrawerOpen(true)
      return
    }

    await submitAction(action)
  }

  const handleSubmitCancel = async () => {
    const reason = cancelReason.trim()
    if (!reason) {
      const message = "Please provide a reason for cancellation."
      setError(message)
      toast.error(message)
      return
    }

    if (!selectedDate || !selectedSessionId || !selectedTime) {
      const message = "Please select one of your available times."
      setError(message)
      toast.error(message)
      return
    }

    if (bookedTimeSet.has(selectedTime)) {
      const message = "That time is already booked. Please choose another slot."
      setError(message)
      toast.error(message)
      return
    }

    const isSameSlot =
      selectedSessionId === appointment.sessionId &&
      selectedDate === appointment.date &&
      selectedTime === (appointment.timeValue || "")
    if (isSameSlot) {
      const message = "Please choose a different available time from the current appointment."
      setError(message)
      toast.error(message)
      return
    }

    setLoadingAction("Reschedule")
    setError("")

    try {
      const response = await fetch("/api/appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: Number(appointment.id),
          action: "Reschedule",
          sessionId: Number(selectedSessionId),
          appointmentTime: selectedTime,
          reasonCancel: reason,
        }),
      })

      const result = await response.json()
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to reschedule this appointment")
      }

      toast.success(
        result.emailSent
          ? `Appointment moved to the new time. ${appointment.patientName} has been emailed.`
          : "Appointment moved to the new time."
      )
      setDrawerOpen(false)
      resetCancelForm()
      router.refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to reschedule this appointment"
      setError(message)
      toast.error(message)
    } finally {
      setLoadingAction("")
    }
  }

  const openLabDialog = () => {
    setMenuOpen(false)
    setLabDialogOpen(true)
  }

  const openPrescriptionDialog = () => {
    setMenuOpen(false)
    setPrescriptionText("")
    setPrescriptionDialogOpen(true)
  }

  const printPrescription = () => {
    const prescription = escapeHtml(prescriptionText.trim())
    const doctorSignature = appointment.doctorSignature?.startsWith("data:image/")
      ? appointment.doctorSignature
      : ""
    const signatureHtml = doctorSignature
      ? `<img class="doctor-signature" src="${escapeHtml(doctorSignature)}" alt="Doctor signature"/>`
      : `<span class="signature-line"></span>`
    const clinicHeader = `<header class="clinic-header"><img src="${escapeHtml(`${window.location.origin}${CLINIC_DETAILS.logo}`)}" alt="${escapeHtml(CLINIC_DETAILS.name)} logo"/><div class="clinic-info"><strong>${escapeHtml(CLINIC_DETAILS.name)}</strong><span>${escapeHtml(CLINIC_DETAILS.tagline)}</span><span>${escapeHtml(CLINIC_DETAILS.address)}</span><span>${escapeHtml(CLINIC_DETAILS.email)} · ${escapeHtml(CLINIC_DETAILS.facebookName)}</span></div><div class="clinic-title">PRESCRIPTION</div></header>`
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Prescription</title><style>
      @page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}body{margin:0;font:14px Arial,sans-serif;color:#171717}.rx-page{min-height:277mm;border:1px solid #ddd;padding:18px 24px;position:relative}.clinic-header{display:grid;grid-template-columns:64px minmax(0,1fr) 150px;gap:12px 14px;align-items:start;background:#eaf5f2;color:#153b3a;padding:12px 14px;border-bottom:4px solid #0f766e}.clinic-header img{width:64px;height:64px;object-fit:contain}.clinic-info{display:grid;gap:3px;font-size:9px}.clinic-info strong{font-size:19px;line-height:1.1}.clinic-info span:first-of-type{color:#376866}.clinic-title{text-align:right;font-size:20px;font-weight:900;line-height:1.1}.patient{display:grid;grid-template-columns:1fr 100px 100px;gap:20px;margin-top:20px}.address-date{display:grid;grid-template-columns:1fr 190px;gap:18px;margin-top:12px}.line{border-bottom:1px solid #777;min-height:25px}.rx-mark{font-family:Georgia,serif;font-size:88px;font-weight:bold;line-height:1;margin-top:32px}.prescription{min-height:145mm;white-space:pre-wrap;line-height:1.6;padding:12px 8px}.footer{position:absolute;right:28px;bottom:24px;width:270px;text-align:center;line-height:1.5}.signature{display:grid;grid-template-columns:1fr 190px;margin-top:18px;text-align:center}.signature-mark{display:flex;height:48px;align-items:flex-end;justify-content:center}.doctor-signature{width:180px;height:48px;object-fit:contain;filter:brightness(0);transform:translateY(20px)}.signature-line{display:block;width:180px;border-bottom:1px solid #777;transform:translateY(20px)}.doctor-name-line{border-bottom:1px solid #777;padding-bottom:3px;font-family:Arial,sans-serif;font-size:14px;font-style:normal;font-weight:normal;letter-spacing:0;line-height:1.2;white-space:nowrap;text-align:center}.license-line{margin-top:7px;text-align:center}.rx-page b{font-weight:600}
    </style></head><body><main class="rx-page">${clinicHeader}<div class="patient"><div class="line">Patient's Name: <b>${escapeHtml(labPatientName)}</b></div><div class="line">Age: <b>${escapeHtml(appointment.patientAge || "")}</b></div><div class="line">Sex: <b>${escapeHtml(appointment.patientGender || "")}</b></div></div><div class="address-date"><div class="line">Address: <b>${escapeHtml(appointment.patientAddress || "—")}</b></div><div class="line">Date: <b>${escapeHtml(appointment.date || todayIso())}</b></div></div><div class="rx-mark">Rx</div><div class="prescription">${prescription}</div><div class="footer"><div class="signature"><div></div><div><div class="signature-mark">${signatureHtml}</div><div class="doctor-name-line">${escapeHtml(appointment.doctorName || "—")}</div><div class="license-line">Lic. No.: <b>${escapeHtml(appointment.doctorLicenseNumber || "—")}</b></div></div></div></div></main></body></html>`
    const preview = window.open("", "_blank", "width=900,height=760")
    if (!preview) {
      toast.error("Allow pop-ups to open the prescription print preview.")
      return
    }
    preview.document.open()
    preview.document.write(html)
    preview.document.close()
    let printStarted = false
    const openPrinterDialog = () => {
      if (printStarted || preview.closed) return
      printStarted = true
      preview.focus()
      preview.print()
    }
    preview.onload = openPrinterDialog
    preview.onafterprint = () => preview.close()
    window.setTimeout(openPrinterDialog, 300)
  }

  const printLabRequest = () => {
    const patient = labPatientName
    const age = appointment.patientAge || "—"
    const sex = appointment.patientGender || "—"
    const date = appointment.date || todayIso()
    const doctorSignature = appointment.doctorSignature?.startsWith("data:image/")
      ? appointment.doctorSignature
      : ""
    const signatureHtml = doctorSignature
      ? `<img class="signature-image" src="${escapeHtml(doctorSignature)}" alt="Doctor signature"/>`
      : `<span>_________________________</span>`
    const printClinicHeader = `<img src="${escapeHtml(`${window.location.origin}${CLINIC_DETAILS.logo}`)}" alt="${escapeHtml(CLINIC_DETAILS.name)} logo" style="width:64px;height:64px;object-fit:contain"/><div style="min-width:0;color:#153b3a"><div style="font-size:19px;font-weight:800;line-height:1.1">${escapeHtml(CLINIC_DETAILS.name)}</div><div style="margin-top:3px;font-size:9px;color:#376866">${escapeHtml(CLINIC_DETAILS.tagline)}</div><div style="margin-top:4px;font-size:9px">${escapeHtml(CLINIC_DETAILS.address)}</div><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px;font-size:9px"><a href="mailto:${escapeHtml(CLINIC_DETAILS.email)}" style="display:inline-flex;align-items:center;gap:4px;color:#0f766e;text-decoration:none"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>${escapeHtml(CLINIC_DETAILS.email)}</a><a href="${escapeHtml(CLINIC_DETAILS.facebookUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:4px;color:#0f766e;text-decoration:none"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.4 21v-8h2.8l.4-3h-3.2V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.4-.1-2.7-.1-2.7 0-4.5 1.6-4.5 4.6V10H6.7v3h2.8v8z"/></svg>${escapeHtml(CLINIC_DETAILS.facebookName)}</a></div></div>`
    const field = (id: string) => escapeHtml(getLabTextFieldValue(id))
    const printBox = (id: string, label: string) => `<span class="item"><i class="box">${selectedLabTests[id] ? "✓" : ""}</i>${label}</span>`

    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Laboratory Request Form</title><style>
      @page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}body{margin:0;font:11px Arial,sans-serif;color:#171717}.lab-wrap{border:1px solid #d7d7d7}.lab-top{display:flex;justify-content:space-between;align-items:center;background:#101a2d;color:#fff;min-height:92px;padding:14px 22px}.brand{font-size:31px;font-weight:900;color:#d51d28;letter-spacing:-2px}.brand small{display:block;font-size:8px;letter-spacing:0;color:#fff}.title{text-align:right;font-size:25px;font-weight:900;line-height:1.05;text-transform:uppercase}.content{padding:24px 28px}.patient{display:grid;grid-template-columns:1fr 100px 100px;gap:18px}.address{display:grid;grid-template-columns:1fr 190px;gap:18px;margin:9px 0}.line{border-bottom:1px solid #777;min-height:21px}.section{margin-top:10px;page-break-inside:avoid}.section-title{font-size:13px;margin-bottom:6px}.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 18px}.grid5{display:grid;grid-template-columns:repeat(5,1fr);gap:4px 18px}.radio-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 20px}.heart{display:flex;gap:64px}.item{display:flex;gap:5px;line-height:1.1;min-height:19px}.box{width:15px;height:15px;border:1px solid #777;display:inline-flex;align-items:center;justify-content:center;flex:0 0 15px;font-size:13px;font-weight:bold;line-height:1;color:#000}.fast{display:flex;gap:35px;margin:3px 0 8px 93px}.write{display:inline-block;min-width:190px;border-bottom:1px solid #777}.contrast-options{display:inline-flex;gap:8px;white-space:nowrap}.signature{display:grid;grid-template-columns:1fr 190px;margin-top:18px;text-align:center}.signature-mark{display:flex;height:48px;align-items:flex-end;justify-content:center}.signature-image{width:180px;height:48px;object-fit:contain;filter:brightness(0);transform:translateY(20px)}.doctor-name-line{border-bottom:1px solid #777;padding-bottom:3px;font-weight:bold}.license-line{margin-top:7px}.return{border:1px solid #333;font-size:16px;font-weight:bold;margin-top:18px;padding:9px 12px}@media print{.lab-wrap{border:0}}
    </style></head><body><div class="lab-wrap"><div class="lab-top" style="display:grid;grid-template-columns:64px minmax(0,1fr) 150px;gap:12px 14px;align-items:start;background:#eaf5f2;color:#153b3a;min-height:105px;padding:12px 18px;border-bottom:4px solid #0f766e">${printClinicHeader}<div class="title" style="text-align:right;font-size:20px;color:#153b3a">Laboratory<br/>Request Form</div></div><div class="content">
      <div class="patient"><div class="line">Patient: <b>${escapeHtml(patient)}</b></div><div class="line">Age: <b>${escapeHtml(age)}</b></div><div class="line">Sex: <b>${escapeHtml(sex)}</b></div></div><div class="address"><div class="line">Address: <b>${escapeHtml(appointment.patientAddress || "—")}</b></div><div class="line">Date: <b>${escapeHtml(date)}</b></div></div>
      <div class="section"><div class="section-title">LABS:</div><div class="fast">${printBox("fasting", "Fasting 10 hrs")}${printBox("non-fasting", "Non-Fasting")}</div><div class="grid4">${["Sodium (NA)","HbA1c","FBS","Urinalysis","Potassium (K)","Total Bili","CBC","Fecalysis","BUN","Direct Bili","ALT","Albumin","Creatinine","Ind Bili","AST","Phosphorus","Microalbumin/Creatinine Ratio","Calcium","ALK Phos","Fasting Lipid Profile","75 gm OGTT","Uric Acid"].map((item) => printBox(item, item)).join("")}</div><div class="item" style="margin-top:8px">${printBox("24-hour-urine", `24-hour urine collection for <span class="write">${field("24-hour-urine")}</span>`)}</div></div>
      <div class="section"><div class="section-title">RADIOLOGY</div><div class="radio-grid">${printBox("chest-xray", "CHEST X-RAY PA/Lat")}<div>${printBox("xray", `X-RAY <span class="write">${field("xray")}</span>`)}</div><div>${printBox("ultrasound", `ULTRASOUND OF <span class="write">${field("ultrasound")}</span>`)}</div><span></span><div>${printBox("ct-scan", `CT SCAN <span class="write">${field("ct-scan")}</span> <span class="contrast-options"><span>with contrast</span><span>without contrast</span></span>`)}</div><span></span><div>${printBox("mri", `MRI <span class="write">${field("mri")}</span> <span class="contrast-options"><span>with contrast</span><span>without contrast</span></span>`)}</div></div></div>      <div class="section">OTHER LABS <span class="write" style="width:78%">${field("other-labs")}</span><br/><br/>DIAGNOSIS <span class="write" style="width:78%">${field("diagnosis")}</span></div><div class="signature"><div></div><div><div class="signature-mark">${signatureHtml}</div><div class="doctor-name-line"><b>${escapeHtml(appointment.doctorName || "—")}</b></div><div class="license-line">LICENSE NO.: <span class="write">${field("license-number")}</span></div></div></div><div class="return">RETURN APPOINTMENT: ${field("return-appointment")}</div></div></div></body></html>`

    const preview = window.open("", "_blank", "width=960,height=760")
    if (!preview) {
      toast.error("Allow pop-ups to open the laboratory request print preview.")
      return
    }

    preview.document.open()
    preview.document.write(html)
    preview.document.close()

    let printStarted = false
    const openPrinterDialog = () => {
      if (printStarted || preview.closed) return
      printStarted = true
      preview.focus()
      preview.print()
    }

    preview.onload = openPrinterDialog
    preview.onafterprint = () => preview.close()
    window.setTimeout(openPrinterDialog, 300)
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-9 w-9 p-0">
            <span className="sr-only">Open appointment actions</span>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {walkInMode ? (
            <DropdownMenuItem onSelect={() => {
              setMenuOpen(false)
              router.push(`/doctor/walk-in/${appointment.id}`)
            }}>
              <Eye className="mr-2 h-4 w-4" />
              View details
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={!canConfirm || loadingAction === "Confirm"} onSelect={() => handleAction("Confirm") }>
              <CheckCircle2 className="mr-2 h-4 w-4" />
              Confirm
            </DropdownMenuItem>
          )}
          {walkInMode && walkInRecord ? (
            <>
              <DropdownMenuItem onSelect={() => {
                setMenuOpen(false)
                setWalkInEditOpen(true)
              }}>
                <PenLine className="mr-2 h-4 w-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => {
                setMenuOpen(false)
                setWalkInDeleteOpen(true)
              }}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuItem disabled={!canComplete || loadingAction === "Complete"} onSelect={() => handleAction("Complete") }>
            <Check className="mr-2 h-4 w-4" />
            {walkInMode ? "Completed" : "Complete"}
          </DropdownMenuItem>
          {!walkInMode && canMarkFailedToVisit ? (
            <DropdownMenuItem disabled={loadingAction === "FailedToVisit"} onSelect={() => handleAction("FailedToVisit")}>
              <X className="mr-2 h-4 w-4" />
              Failed to Visit
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onSelect={() => {
              setMenuOpen(false)
              printSingleAppointment(toPrintAppointment(appointment))
            }}
          >
            <Printer className="mr-2 h-4 w-4" />
            Print
          </DropdownMenuItem>
          {statusValue === "completed" ? (
            <>
              <DropdownMenuItem onSelect={openLabDialog}>
                <Printer className="mr-2 h-4 w-4" />
                Laboratory Request Form
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={openPrescriptionDialog}>
                <Printer className="mr-2 h-4 w-4" />
                Print Prescription
              </DropdownMenuItem>
            </>
          ) : null}
          {!walkInMode ? (
            <DropdownMenuItem variant="destructive" disabled={!canCancel} onSelect={() => handleAction("Cancel") }>
              <X className="mr-2 h-4 w-4" />
              {isAwaitingCancellation ? "Approve cancel" : "Cancel"}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {walkInRecord ? (
        <WalkInRecordDialogs
          record={walkInRecord}
          editOpen={walkInEditOpen}
          onEditOpenChange={setWalkInEditOpen}
          deleteOpen={walkInDeleteOpen}
          onDeleteOpenChange={setWalkInDeleteOpen}
        />
      ) : null}

      <Dialog open={labDialogOpen} onOpenChange={setLabDialogOpen}>
        <DialogContent className="max-w-4xl overflow-hidden rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold uppercase tracking-tight text-foreground">Laboratory Request Form</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Generate the laboratory request form for the selected appointment.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[75vh] overflow-y-auto rounded-2xl border border-border bg-white p-4 text-slate-900">
            <div className="border border-slate-300">
              <div className="grid grid-cols-[64px_minmax(0,1fr)_150px] items-start gap-x-4 gap-y-3 border-b-4 border-teal-700 bg-[#eaf5f2] px-5 py-4 text-[#153b3a]">
                <Image src={CLINIC_DETAILS.logo} alt={`${CLINIC_DETAILS.name} logo`} width={64} height={64} className="size-16 shrink-0 object-contain" />
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold leading-tight text-[#153b3a]">{CLINIC_DETAILS.name}</h2>
                  <p className="text-[10px] font-medium text-teal-800">{CLINIC_DETAILS.tagline}</p>
                  <p className="mt-1 text-[10px] text-slate-700">{CLINIC_DETAILS.address}</p>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[10px]">
                    <Link href={`mailto:${CLINIC_DETAILS.email}`} className="inline-flex items-center gap-1 text-teal-800 hover:underline">
                      <Mail className="size-3" />
                      {CLINIC_DETAILS.email}
                    </Link>
                    <Link href={CLINIC_DETAILS.facebookUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-teal-800 hover:underline">
                      <Facebook className="size-3" />
                      {CLINIC_DETAILS.facebookName}
                    </Link>
                  </div>
                </div>
                <div className="pt-1 text-right text-base font-black uppercase leading-tight text-[#153b3a] sm:text-xl">Laboratory<br />Request Form</div>
              </div>
              <div className="lab-request-form space-y-3 p-5 text-[11px] text-slate-900 [&_label]:text-slate-900 [&_strong]:text-slate-950">
                <style>{`
                  .lab-request-form input[type="checkbox"] {
                    appearance: none !important;
                    pointer-events: auto !important;
                    position: relative;
                    z-index: 1;
                    cursor: pointer;
                    width: 16px;
                    height: 16px;
                    margin: 1px 0 0;
                    flex: 0 0 16px;
                    border: 1px solid #000 !important;
                    border-radius: 0;
                    background: #fff !important;
                    accent-color: transparent;
                  }
                  .lab-request-form input[type="checkbox"]:checked {
                    background-color: #fff !important;
                    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8l3 3 7-7' fill='none' stroke='%23000' stroke-width='2'/%3E%3C/svg%3E");
                    background-position: center;
                    background-repeat: no-repeat;
                    background-size: 13px 13px;
                  }
                  .lab-request-form label {
                    cursor: pointer;
                  }
                `}</style>
                <div className="grid grid-cols-[1fr_90px_90px] gap-4">
                  <div className="border-b border-slate-500 pb-1">Patient: <strong>{labPatientName}</strong></div>
                  <div className="border-b border-slate-500 pb-1">Age: <strong>{appointment.patientAge || "—"}</strong></div>
                  <div className="border-b border-slate-500 pb-1">Sex: <strong>{appointment.patientGender || "—"}</strong></div>
                </div>
                <div className="grid grid-cols-[1fr_180px] gap-4">
                  <div className="border-b border-slate-500 pb-1">Address: <strong>{appointment.patientAddress || "—"}</strong></div>
                  <div className="border-b border-slate-500 pb-1">Date: <strong>{appointment.date || "—"}</strong></div>
                </div>

                <div>
                  <div className="mb-1 font-medium">LABS:</div>
                  <div className="mb-2 ml-20 flex gap-8">{renderLabCheckbox("fasting", "Fasting 10 hrs")}{renderLabCheckbox("non-fasting", "Non-Fasting")}</div>
                  <div className="grid grid-cols-4 gap-x-4 gap-y-1">
                    {["Sodium (NA)", "HbA1c", "FBS", "Urinalysis", "Potassium (K)", "Total Bili", "CBC", "Fecalysis", "BUN", "Direct Bili", "ALT", "Albumin", "Creatinine", "Ind Bili", "AST", "Phosphorus", "Microalbumin/Creatinine Ratio", "Calcium", "ALK Phos", "Fasting Lipid Profile", "75 gm OGTT", "Uric Acid"].map((item) => renderLabCheckbox(item, item))}
                  </div>
                  <div className="mt-2 flex items-center gap-2">{renderLabCheckbox("24-hour-urine", "24-hour urine collection for")}{renderLabTextField("24-hour-urine", "min-w-48")}</div>
                </div>
                <div><div className="mb-1 font-medium">HEART STATION</div><div className="flex gap-16">{renderLabCheckbox("12-lead-ecg", "12 Lead ECG")}{renderLabCheckbox("2d-echo", "2D Echo")}</div></div>
                <div><div className="mb-1 font-medium">NUCLEAR MEDICINE</div><div className="grid grid-cols-5 gap-x-4 gap-y-1">{["TSH", "FT4", "FT3", "Testosterone", "Prolactin", "Thyroglobulin (Tg)", "Tg Antibodies (TgAb)", "Thyroid Peroxidase\nAntibodies (TPOAb)", "Cortisol", "Estradiol"].map((item) => renderLabCheckbox(item, item))}</div></div>
                <div>
                  <div className="mb-1 font-medium">RADIOLOGY</div>
                  <div className="grid grid-cols-2 gap-x-5 gap-y-2">
                    {renderLabCheckbox("chest-xray", "CHEST X-RAY PA/Lat")}
                    <div className="flex items-end gap-1">{renderLabCheckbox("xray", "X-RAY")}{renderLabTextField("xray", "min-w-40")}</div>
                    <div className="flex items-end gap-1">{renderLabCheckbox("ultrasound", "ULTRASOUND OF")}{renderLabTextField("ultrasound", "min-w-32")}</div>
                    <span />
                    <div className="flex flex-wrap items-end gap-1">{renderLabCheckbox("ct-scan", "CT SCAN")}{renderLabTextField("ct-scan", "min-w-28")}<span>with contrast</span><span>without contrast</span></div>
                    <span />
                    <div className="flex flex-wrap items-end gap-1">{renderLabCheckbox("mri", "MRI")}{renderLabTextField("mri", "min-w-28")}<span>with contrast</span><span>without contrast</span></div>
                  </div>
                </div>
                <div className="space-y-2"><div className="flex items-end gap-2">OTHER LABS {renderLabTextField("other-labs", "w-4/5")}</div><div className="flex items-end gap-2">DIAGNOSIS {renderLabTextField("diagnosis", "w-4/5")}</div></div>
                <div className="grid grid-cols-[1fr_190px] gap-4 pt-2"><div /><div className="text-center"><div className="flex h-12 items-end justify-center">{appointment.doctorSignature?.startsWith("data:image/") ? <Image src={appointment.doctorSignature} alt="Doctor signature" width={180} height={48} unoptimized className="h-12 w-full max-w-[180px] translate-y-[20px] object-contain [filter:brightness(0)]" /> : <span className="translate-y-[20px]">_________________________</span>}</div><div className="border-b border-slate-500 pb-1 font-bold">{appointment.doctorName || "—"}</div><div className="mt-2 flex items-end justify-center gap-1">LICENSE NO.: {renderLabTextField("license-number", "w-28")}</div></div></div>
                <div className="flex items-end gap-2 border border-slate-700 p-2 text-base font-bold">RETURN APPOINTMENT: {renderLabTextField("return-appointment", "flex-1 text-base")}</div>
              </div>
            </div>
          </div>

          <DialogFooter className="flex justify-end">
            <Button variant="outline" onClick={() => setLabDialogOpen(false)}>Close</Button>
            <Button onClick={() => {
              setLabDialogOpen(false)
              printLabRequest()
            }}>Print Laboratory Form</Button>
          </DialogFooter>
        </DialogContent>
        </Dialog>

        <Dialog open={prescriptionDialogOpen} onOpenChange={setPrescriptionDialogOpen}>
          <DialogContent className="max-w-4xl overflow-hidden rounded-3xl">
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold uppercase tracking-tight text-foreground">Prescription</DialogTitle>
              <DialogDescription>Enter or update the prescription details below. The content will be printed beneath the Rx mark.</DialogDescription>
            </DialogHeader>
            <div className="max-h-[75vh] overflow-y-auto rounded-2xl border border-slate-300 bg-white p-5 text-slate-900">
              <div className="mb-5 grid grid-cols-[56px_minmax(0,1fr)] items-start gap-3 border-b-4 border-teal-700 bg-[#eaf5f2] px-4 py-3 text-[#153b3a] sm:grid-cols-[64px_minmax(0,1fr)_150px] sm:gap-4 sm:px-5">
                <Image src={CLINIC_DETAILS.logo} alt={`${CLINIC_DETAILS.name} logo`} width={64} height={64} className="size-14 object-contain sm:size-16" />
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold leading-tight sm:text-lg">{CLINIC_DETAILS.name}</h2>
                  <p className="text-[10px] font-medium text-teal-800">{CLINIC_DETAILS.tagline}</p>
                  <p className="mt-1 text-[10px]">{CLINIC_DETAILS.address}</p>
                  <p className="mt-1 break-all text-[10px]">{CLINIC_DETAILS.email} · {CLINIC_DETAILS.facebookName}</p>
                </div>
                <p className="col-span-2 text-right text-lg font-black uppercase leading-tight sm:col-span-1 sm:pt-1 sm:text-xl">Prescription</p>
              </div>
              <div className="grid grid-cols-[1fr_90px_90px] gap-4 text-[11px]">
                <div className="border-b border-slate-500 pb-1">Patient's Name: <strong>{labPatientName}</strong></div>
                <div className="border-b border-slate-500 pb-1">Age: <strong>{appointment.patientAge || "—"}</strong></div>
                <div className="border-b border-slate-500 pb-1">Sex: <strong>{appointment.patientGender || "—"}</strong></div>
              </div>
              <div className="mt-3 grid grid-cols-[1fr_190px] gap-4 text-[11px]">
                <div className="border-b border-slate-500 pb-1">Address: <strong>{appointment.patientAddress || "—"}</strong></div>
                <div className="border-b border-slate-500 pb-1">Date: <strong>{appointment.date || todayIso()}</strong></div>
              </div>
              <div className="mt-6 font-serif text-8xl font-bold leading-none">Rx</div>
              <textarea
                value={prescriptionText}
                onChange={(event) => setPrescriptionText(event.target.value)}
                placeholder="Type prescription details here..."
                aria-label="Prescription details"
                className="mt-3 min-h-[360px] w-full resize-y border-0 border-b border-slate-500 bg-transparent px-2 py-3 text-base leading-7 text-slate-900 outline-none focus:border-slate-900 focus:ring-0"
              />
              <div className="mt-8 grid grid-cols-[1fr_190px] gap-4 text-center text-sm">
                <div />
                <div>
                  <div className="flex h-12 items-end justify-center">
                    {appointment.doctorSignature?.startsWith("data:image/") ? (
                      <Image src={appointment.doctorSignature} alt="Doctor signature" width={180} height={48} unoptimized className="h-12 w-full max-w-[180px] translate-y-[20px] object-contain [filter:brightness(0)]" />
                    ) : (
                      <span className="w-full translate-y-[20px] border-b border-slate-500" />
                    )}
                  </div>
                  <div className="border-b border-slate-500 pb-1 font-normal whitespace-nowrap text-center">{appointment.doctorName || "—"}</div>
                  <div className="mt-2 flex items-end justify-center gap-1">
                    <span>Lic. No.:</span>
                    <span className="inline-block w-28 border-b border-slate-500 text-left">{appointment.doctorLicenseNumber || "—"}</span>
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPrescriptionDialogOpen(false)}>Close</Button>
              <Button onClick={printPrescription}>Print Prescription</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Drawer
          open={drawerOpen}
          onOpenChange={(open) => {
            setDrawerOpen(open)
            if (!open) resetCancelForm()
          }}
          direction="right"
        >
          <DrawerContent className="flex h-full max-h-[calc(100vh-4rem)] flex-col overflow-hidden">
            <DrawerHeader>
              <DrawerTitle>Cancel & Reschedule</DrawerTitle>
              <DrawerDescription>
                Add a reason for cancellation, then choose one of your available times.
              </DrawerDescription>
            </DrawerHeader>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
              <div className="rounded-3xl border border-border bg-card p-4">
                <p className="text-sm text-muted-foreground">Current appointment</p>
                <p className="mt-2 text-base font-semibold">{appointment.date} at {appointment.time}</p>
                <p className="mt-1 text-sm text-muted-foreground">{appointment.patientName}</p>
              </div>

              <div className="space-y-3">
                <Label htmlFor={`cancel-reason-${appointment.id}`}>Reason for cancellation</Label>
                <Textarea
                  id={`cancel-reason-${appointment.id}`}
                  value={cancelReason}
                  onChange={(event) => {
                    setCancelReason(event.target.value)
                    setError("")
                  }}
                  placeholder="Add a brief reason for the cancellation"
                  className="min-h-[120px]"
                />
              </div>

              <div className="space-y-2">
                <Label>Your available date</Label>
                <Calendar
                  selected={selectedCalendarDate}
                  onSelect={(date) => {
                    if (!date) return
                    setSelectedDate(toIsoDate(date))
                    setSelectedSessionId("")
                    setSelectedTime("")
                    setError("")
                  }}
                  disabled={(date) => toIsoDate(date) < todayIso()}
                  getIndicator={(date) => getDateIndicator(toIsoDate(date))}
                />
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Available session
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-red-500" />
                    Session full or passed
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Your available time</Label>
                {loadingSessions ? (
                  <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                    Loading your available times...
                  </div>
                ) : sessionError ? (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    {sessionError}
                  </div>
                ) : !selectedDate ? (
                  <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                    Select a date to view your available times.
                  </div>
                ) : loadingBookedTimes ? (
                  <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                    Checking booked times...
                  </div>
                ) : selectedDateSessions.length === 0 || selectedDateTimeSlots.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                    No available times on this date.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedDateSessions.map((session) => (
                      <div key={session.id} className="rounded-2xl border border-border p-3">
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <p className="text-sm font-medium">
                            {formatAppointmentTime(session.startTime)} – {formatAppointmentTime(session.endTime)}
                          </p>
                          <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold">
                            {session.id === appointment.sessionId
                              ? "Current"
                              : `${session.slots} slot${session.slots === 1 ? "" : "s"}`}
                          </span>
                        </div>
                        <div className="grid gap-2">
                          {selectedDateTimeSlots
                            .filter(([, slotSession]) => slotSession.id === session.id)
                            .map(([slot, slotSession]) => {
                              const isSelected = selectedSessionId === slotSession.id && selectedTime === slot
                              const isCurrent =
                                slotSession.id === appointment.sessionId &&
                                selectedDate === appointment.date &&
                                slot === (appointment.timeValue || "")
                              const isBooked = bookedTimeSet.has(slot) || isCurrent
                              const isPast = !isSlotInFuture(selectedDate, slot)
                              const disabled = isBooked || isPast
                              return (
                                <button
                                  key={`${slotSession.id}-${slot}`}
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => {
                                    if (disabled) return
                                    setSelectedSessionId(slotSession.id)
                                    setSelectedTime(slot)
                                    setError("")
                                  }}
                                  className={
                                    `flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition ` +
                                    (isSelected
                                      ? "border-primary bg-primary/10"
                                      : isBooked
                                        ? "cursor-not-allowed border-red-100 bg-red-50 text-red-600"
                                        : isPast
                                          ? "cursor-not-allowed border-border bg-muted/50 text-muted-foreground"
                                          : "border-border bg-background hover:border-primary/70")
                                  }
                                >
                                  <span>{formatAppointmentTime(slot)}</span>
                                  <span className="text-xs font-medium">
                                    {isBooked
                                      ? "Booked"
                                      : isPast
                                        ? "Time passed"
                                        : isSelected
                                          ? "Selected"
                                          : ""}
                                  </span>
                                </button>
                              )
                            })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>

            <DrawerFooter>
              <DrawerClose asChild>
                <Button variant="outline">Close</Button>
              </DrawerClose>
              <Button onClick={handleSubmitCancel} disabled={loadingAction === "Reschedule"}>
                {loadingAction === "Reschedule" ? "Submitting..." : "Submit"}
              </Button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </>
        )
    }

    export const columns: ColumnDef<DoctorAppointmentRow>[] = [
      {
        accessorKey: "patientName",
        header: "Patient",
        cell: ({ row }) => {
          const appointment = row.original
          return (
            <div className="flex items-center gap-3">
              <Avatar size="sm">
                {appointment.patientAvatar ? (
                  <AvatarImage src={appointment.patientAvatar} alt={appointment.patientName} />
                ) : (
                  <AvatarFallback>{appointment.patientName.split(" ").slice(0, 2).map((part) => part[0]).join("")}</AvatarFallback>
                )}
              </Avatar>
              <div className="min-w-0 space-y-1">
                <Link href={`/doctor/appointments/${appointment.id}`} className="text-primary hover:underline">
                  {String(row.getValue("patientName"))}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {appointment.patientAge} · {appointment.patientGender}
                </p>
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: "specialty",
        header: "Appointment Type",
        cell: ({ row }) => row.getValue("specialty"),
      },
      {
        accessorKey: "date",
        header: "Date",
        cell: ({ row }) => formatDateValue(String(row.getValue("date") ?? "")),
      },
      {
        accessorKey: "time",
        header: "Time",
        cell: ({ row }) => row.getValue("time"),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const status = String(row.getValue("status"))
          const normalized = status.toLowerCase()
          let badgeClass = "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:ring-slate-700"

          if (normalized === "confirmed") {
            badgeClass = "bg-blue-100 text-blue-800 ring-1 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-800/60"
          } else if (normalized === "completed") {
            badgeClass = "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-800/60"
          } else if (normalized === "awaiting cancellation" || normalized === "cancel requested") {
            badgeClass = "bg-amber-100 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800/60"
          } else if (normalized === "cancelled" || normalized === "canceled") {
            badgeClass = "bg-rose-100 text-rose-800 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-800/60"
          } else if (normalized === "pending") {
            badgeClass = "bg-amber-100 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800/60"
          }

          return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${badgeClass}`}>{status}</span>
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => <DoctorAppointmentActionsCell appointment={row.original} />,
      },
    ]
