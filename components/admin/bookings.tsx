'use client'

import { useState, type ReactNode } from 'react'
import {
  Ban,
  BadgeCheck,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Globe,
  Mail,
  Phone,
  RotateCcw,
  Store,
  Tag,
  UserX,
  XCircle,
} from 'lucide-react'
import { Booking } from '@/types/turf'
import { formatSlotTime, formatTaka } from '@/utils/time'
import { adminFetch, errorMessage } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Modal, Spinner } from '@/components/admin/ui'
import { formatDateStr, formatTimestamp, shortRef } from '@/components/admin/format'

/* ------------------------------------------------------------------ */
/* Derived values                                                      */
/* ------------------------------------------------------------------ */

export function advanceOf(b: Booking): number {
  return Number(b.advance_fee ?? 0)
}

export function remainingOf(b: Booking): number {
  if (b.remaining_amount !== undefined && b.remaining_amount !== null) return Number(b.remaining_amount)
  return Math.max(0, Number(b.total_price || 0) - advanceOf(b))
}

/** What the customer still owes (0 for cancelled / no-show bookings). */
export function bookingDue(b: Booking): number {
  if (b.status === 'cancelled' || b.status === 'no_show') return 0
  if (b.remaining_payment_status === 'Paid') return 0
  return remainingOf(b) + (b.advance_paid ? 0 : advanceOf(b))
}

/** Money already received for this booking. */
export function bookingCollected(b: Booking): number {
  if (b.status === 'cancelled') return 0
  let sum = b.advance_paid ? advanceOf(b) : 0
  if (b.remaining_payment_status === 'Paid') sum += remainingOf(b)
  return sum
}

/** A customer used "bKash Send Money" and staff must check the TrxID in the bKash app. */
export function needsVerification(b: Booking): boolean {
  return b.payment_status === 'Pending Verification' && b.status !== 'cancelled'
}

export function bkashReference(b: Booking): { sender?: string; trx?: string } {
  const d = b.payment_details || {}
  return {
    sender: d.sender_number || d.customer_bkash_number || undefined,
    trx: d.transaction_id || d.trx_id || undefined,
  }
}

export function paymentMethodLabel(method: Booking['payment_method'] | undefined): string {
  switch (method) {
    case 'BKASH':
      return 'bKash gateway'
    case 'BKASH_PERSONAL':
      return 'bKash Send Money'
    case 'CASH':
      return 'Cash'
    default:
      return method || '—'
  }
}

/* ------------------------------------------------------------------ */
/* Badges                                                              */
/* ------------------------------------------------------------------ */

const STATUS_STYLES: Record<Booking['status'], { className: string; label: string }> = {
  confirmed: { className: 'badge-green', label: 'Confirmed' },
  pending: { className: 'badge-amber', label: 'Pending' },
  completed: { className: 'badge-blue', label: 'Completed' },
  cancelled: { className: 'badge-red', label: 'Cancelled' },
  no_show: { className: 'badge-slate', label: 'No-show' },
}

export function StatusBadge({ status }: { status: Booking['status'] }) {
  const s = STATUS_STYLES[status] || { className: 'badge-slate', label: status }
  return (
    <span className={s.className}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {s.label}
    </span>
  )
}

export function PaymentBadge({ booking }: { booking: Booking }) {
  const ps = booking.payment_status
  if (ps === 'Pending Verification') return <span className="badge-amber">Awaiting verification</span>
  if (ps === 'Failed') return <span className="badge-red">Payment failed</span>
  if (ps === 'Refunded') return <span className="badge-slate">Refunded</span>
  if (booking.advance_paid || ps === 'Paid') return <span className="badge-green">Advance paid</span>
  return <span className="badge-amber">Advance unpaid</span>
}

export function SourceBadge({ source }: { source?: Booking['source'] }) {
  if (source === 'admin')
    return (
      <span className="badge-violet">
        <Store className="h-3 w-3" /> Counter
      </span>
    )
  if (source === 'phone')
    return (
      <span className="badge-slate">
        <Phone className="h-3 w-3" /> Phone
      </span>
    )
  return (
    <span className="badge-blue">
      <Globe className="h-3 w-3" /> Online
    </span>
  )
}

/** Sender number + TrxID for bKash Send Money bookings. */
export function BkashReference({ booking, compact }: { booking: Booking; compact?: boolean }) {
  const { sender, trx } = bkashReference(booking)
  if (booking.payment_method !== 'BKASH_PERSONAL' && booking.payment_method !== 'BKASH') return null
  if (!sender && !trx) return null
  return (
    <div className={`rounded-lg bg-pink-50 px-2 py-1 font-mono text-[11px] leading-relaxed text-pink-900 ring-1 ring-pink-100 ${compact ? '' : 'mt-1'}`}>
      {trx && (
        <div>
          <span className="font-sans font-semibold text-pink-700">TrxID</span> {trx}
        </div>
      )}
      {sender && (
        <div>
          <span className="font-sans font-semibold text-pink-700">From</span> {sender}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

type PatchBody =
  | { action: 'verify_advance' | 'collect_remaining' | 'reject_payment' }
  | { status: Booking['status'] }
  | { admin_notes: string }

export function useBookingMutation(onUpdated: (b: Booking) => void) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)

  async function run(booking: Booking, body: PatchBody, opts: { key: string; confirm?: string; success: string }) {
    if (opts.confirm && !window.confirm(opts.confirm)) return false
    setBusy(`${booking.id}:${opts.key}`)
    try {
      const updated = await adminFetch<Booking>('/api/bookings', { method: 'PATCH', body: { id: booking.id, ...body } })
      onUpdated(updated)
      toast.success(opts.success)
      return true
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the booking.'))
      return false
    } finally {
      setBusy(null)
    }
  }

  return { busy, run }
}

function ActionButton({
  onClick,
  busy,
  disabled,
  className,
  icon,
  children,
  title,
}: {
  onClick: () => void
  busy: boolean
  disabled?: boolean
  className: string
  icon: ReactNode
  children?: ReactNode
  title?: string
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy} className={`${className} btn-sm whitespace-nowrap`} title={title}>
      {busy ? <Spinner className="h-3.5 w-3.5" /> : icon}
      {children}
    </button>
  )
}

/**
 * Context-aware buttons for one booking. `full` adds the less common actions (no-show, restore).
 */
export function BookingActions({
  booking,
  onUpdated,
  full = false,
}: {
  booking: Booking
  onUpdated: (b: Booking) => void
  full?: boolean
}) {
  const { busy, run } = useBookingMutation(onUpdated)
  const isBusy = (key: string) => busy === `${booking.id}:${key}`
  const anyBusy = !!busy
  const due = bookingDue(booking)
  const verify = needsVerification(booking)
  const { trx } = bkashReference(booking)
  const who = booking.customer_name

  const buttons: ReactNode[] = []

  if (verify) {
    buttons.push(
      <ActionButton
        key="verify"
        className="btn-primary"
        busy={isBusy('verify')}
        disabled={anyBusy}
        icon={<BadgeCheck className="h-3.5 w-3.5" />}
        onClick={() =>
          run(booking, { action: 'verify_advance' }, {
            key: 'verify',
            confirm: trx
              ? `Confirm you received ${formatTaka(advanceOf(booking))} in bKash with TrxID ${trx}?`
              : `Confirm you received ${formatTaka(advanceOf(booking))} from ${who} in bKash?`,
            success: `Payment verified — ${who}'s booking is confirmed.`,
          })
        }
      >
        Verify payment
      </ActionButton>,
      <ActionButton
        key="reject"
        className="btn-danger"
        busy={isBusy('reject')}
        disabled={anyBusy}
        icon={<XCircle className="h-3.5 w-3.5" />}
        onClick={() =>
          run(booking, { action: 'reject_payment' }, {
            key: 'reject',
            confirm: `Reject this payment? ${who}'s booking will be cancelled and the slot released.`,
            success: 'Payment rejected — booking cancelled and slot released.',
          })
        }
      >
        Reject
      </ActionButton>
    )
  }

  if (!verify && due > 0 && (booking.status === 'confirmed' || booking.status === 'completed' || booking.status === 'pending')) {
    buttons.push(
      <ActionButton
        key="collect"
        className="btn-secondary !border-amber-200 !bg-amber-50 !text-amber-800 hover:!bg-amber-100"
        busy={isBusy('collect')}
        disabled={anyBusy}
        icon={<Banknote className="h-3.5 w-3.5" />}
        onClick={() =>
          run(booking, { action: 'collect_remaining' }, {
            key: 'collect',
            confirm: `Record ${formatTaka(due)} collected from ${who}?`,
            success: `${formatTaka(due)} collected — booking fully paid.`,
          })
        }
      >
        Collect {formatTaka(due)}
      </ActionButton>
    )
  }

  if (booking.status === 'confirmed') {
    buttons.push(
      <ActionButton
        key="complete"
        className="btn-secondary"
        busy={isBusy('complete')}
        disabled={anyBusy}
        icon={<Flag className="h-3.5 w-3.5" />}
        onClick={() => run(booking, { status: 'completed' }, { key: 'complete', success: 'Marked as completed.' })}
      >
        Match finished
      </ActionButton>
    )
    if (full) {
      buttons.push(
        <ActionButton
          key="noshow"
          className="btn-secondary"
          busy={isBusy('noshow')}
          disabled={anyBusy}
          icon={<UserX className="h-3.5 w-3.5" />}
          onClick={() =>
            run(booking, { status: 'no_show' }, {
              key: 'noshow',
              confirm: `Mark ${who} as a no-show?`,
              success: 'Marked as no-show.',
            })
          }
        >
          No-show
        </ActionButton>
      )
    }
  }

  if (!verify && (booking.status === 'confirmed' || booking.status === 'pending')) {
    buttons.push(
      <ActionButton
        key="cancel"
        className="btn-ghost text-rose-600 hover:!bg-rose-50 hover:!text-rose-700"
        busy={isBusy('cancel')}
        disabled={anyBusy}
        icon={<Ban className="h-3.5 w-3.5" />}
        onClick={() =>
          run(booking, { status: 'cancelled' }, {
            key: 'cancel',
            confirm: `Cancel ${who}'s booking on ${formatDateStr(booking.booking_date)} at ${formatSlotTime(booking.start_time)}? The slot will be released.`,
            success: 'Booking cancelled and slot released.',
          })
        }
      >
        Cancel
      </ActionButton>
    )
  }

  if (full && (booking.status === 'cancelled' || booking.status === 'no_show' || booking.status === 'completed')) {
    buttons.push(
      <ActionButton
        key="restore"
        className="btn-secondary"
        busy={isBusy('restore')}
        disabled={anyBusy}
        icon={<RotateCcw className="h-3.5 w-3.5" />}
        onClick={() =>
          run(booking, { status: 'confirmed' }, {
            key: 'restore',
            confirm: booking.status === 'cancelled' ? 'Restore this booking? Its slot will be reserved again if still free.' : undefined,
            success: 'Booking set back to confirmed.',
          })
        }
      >
        {booking.status === 'cancelled' ? 'Restore booking' : 'Re-open'}
      </ActionButton>
    )
  }

  if (buttons.length === 0) return <span className="text-xs text-slate-400">—</span>
  return <div className={`flex flex-wrap items-center gap-1.5 ${full ? '' : 'justify-end'}`}>{buttons}</div>
}

/* ------------------------------------------------------------------ */
/* Details modal                                                       */
/* ------------------------------------------------------------------ */

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{children}</span>
    </div>
  )
}

export function BookingDetailsModal({
  booking,
  onClose,
  onUpdated,
}: {
  booking: Booking | null
  onClose: () => void
  onUpdated: (b: Booking) => void
}) {
  return (
    <Modal open={!!booking} onClose={onClose} size="lg" icon={CalendarDays} title={booking ? `Booking ${shortRef(booking.id)}` : ''} description={booking ? `Created ${formatTimestamp(booking.created_at)}` : undefined}>
      {booking && <BookingDetails key={booking.id} booking={booking} onUpdated={onUpdated} />}
    </Modal>
  )
}

function BookingDetails({ booking, onUpdated }: { booking: Booking; onUpdated: (b: Booking) => void }) {
  const toast = useToast()
  const [notes, setNotes] = useState(booking.admin_notes || '')
  const [savingNotes, setSavingNotes] = useState(false)
  const due = bookingDue(booking)
  const { sender, trx } = bkashReference(booking)
  const discount = Number(booking.discount_amount || 0)
  const notesChanged = notes.trim() !== (booking.admin_notes || '').trim()

  const saveNotes = async () => {
    setSavingNotes(true)
    try {
      const updated = await adminFetch<Booking>('/api/bookings', { method: 'PATCH', body: { id: booking.id, admin_notes: notes.trim() || null } })
      onUpdated(updated)
      toast.success('Notes saved.')
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save notes.'))
    } finally {
      setSavingNotes(false)
    }
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.info('Copied to clipboard.')
    } catch {
      // clipboard may be unavailable (http); ignore
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={booking.status} />
        <PaymentBadge booking={booking} />
        <SourceBadge source={booking.source} />
      </div>

      {needsVerification(booking) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">Check this payment in the bKash app</p>
          <p className="mt-0.5 text-sm text-amber-800">
            The customer says they sent {formatTaka(advanceOf(booking))} via bKash Send Money. Match the TrxID and sender number before verifying.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => trx && copy(trx)} className="rounded-xl bg-white p-3 text-left ring-1 ring-amber-200 transition hover:ring-amber-300">
              <span className="block text-xs text-amber-700">Transaction ID</span>
              <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-slate-900">
                {trx || 'Not provided'} {trx && <Copy className="h-3.5 w-3.5 text-slate-400" />}
              </span>
            </button>
            <button type="button" onClick={() => sender && copy(sender)} className="rounded-xl bg-white p-3 text-left ring-1 ring-amber-200 transition hover:ring-amber-300">
              <span className="block text-xs text-amber-700">Sender number</span>
              <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-slate-900">
                {sender || 'Not provided'} {sender && <Copy className="h-3.5 w-3.5 text-slate-400" />}
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Customer</h3>
          <p className="text-base font-semibold text-slate-900">{booking.customer_name}</p>
          <a href={`tel:${booking.customer_phone}`} className="mt-1 flex items-center gap-1.5 text-sm text-pitch-700 hover:underline">
            <Phone className="h-3.5 w-3.5" /> {booking.customer_phone}
          </a>
          {booking.customer_email && (
            <a href={`mailto:${booking.customer_email}`} className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600 hover:underline">
              <Mail className="h-3.5 w-3.5" /> {booking.customer_email}
            </a>
          )}
        </div>
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Session</h3>
          <p className="text-base font-semibold text-slate-900">{booking.field?.name || 'Arena'}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
            <CalendarDays className="h-3.5 w-3.5" /> {formatDateStr(booking.booking_date)}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600">
            <Clock className="h-3.5 w-3.5" /> {formatSlotTime(booking.start_time)} – {formatSlotTime(booking.end_time)}
            {booking.slot_ids && booking.slot_ids.length > 1 && <span className="text-slate-400">· {booking.slot_ids.length} slots</span>}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-100">
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Payment</h3>
        <Row label="Total price">{formatTaka(booking.total_price)}</Row>
        {discount > 0 && (
          <Row label="Discount">
            <span className="inline-flex items-center gap-1 text-pitch-700">
              {booking.coupon_code && (
                <span className="badge-green">
                  <Tag className="h-3 w-3" />
                  {booking.coupon_code}
                </span>
              )}
              −{formatTaka(discount)}
            </span>
          </Row>
        )}
        <Row label="Advance">
          {formatTaka(advanceOf(booking))}{' '}
          <span className={booking.advance_paid ? 'text-pitch-600' : 'text-amber-600'}>· {booking.advance_paid ? 'paid' : 'unpaid'}</span>
        </Row>
        <Row label="Remaining">
          {formatTaka(remainingOf(booking))}{' '}
          <span className={booking.remaining_payment_status === 'Paid' ? 'text-pitch-600' : 'text-amber-600'}>
            · {booking.remaining_payment_status === 'Paid' ? 'paid' : 'unpaid'}
          </span>
        </Row>
        <Row label="Method">{paymentMethodLabel(booking.payment_method)}</Row>
        {(trx || sender) && !needsVerification(booking) && (
          <Row label="bKash reference">
            <span className="font-mono text-xs">
              {trx && <>TrxID {trx}</>}
              {trx && sender && <br />}
              {sender && <>from {sender}</>}
            </span>
          </Row>
        )}
        <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2.5">
          <span className="text-sm font-semibold text-slate-700">Still due</span>
          <span className={`font-display text-lg font-bold ${due > 0 ? 'text-amber-600' : 'text-pitch-700'}`}>
            {due > 0 ? formatTaka(due) : booking.status === 'cancelled' ? '—' : 'Fully paid'}
          </span>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="booking-notes">
          Internal notes
        </label>
        <textarea id="booking-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="input" placeholder="Visible to staff only" />
        {notesChanged && (
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={saveNotes} disabled={savingNotes} className="btn-secondary btn-sm">
              {savingNotes ? <Spinner className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Save notes
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 pt-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Actions</h3>
        <BookingActions booking={booking} onUpdated={onUpdated} full />
      </div>
    </div>
  )
}
