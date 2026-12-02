'use client'

import { useMemo, useState, type SubmitEvent } from 'react'
import Link from 'next/link'
import {
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Lock,
  Pencil,
  RotateCcw,
  Settings2,
  Unlock,
  Wrench,
} from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, FormField, Modal, PageBody, SkeletonCards, Spinner, parseNumber } from '@/components/admin/ui'
import { formatDateStr } from '@/components/admin/format'
import { Field, Slot, SlotTier } from '@/types/turf'
import { determineSlotTier, getSlotDuration, getTierBadgeInfo } from '@/utils/slotGenerator'
import { addDaysToDateStr, formatSlotTime, formatTaka, timeToMinutes, toTimeInputValue, venueNow } from '@/utils/time'

const STATUS_META: Record<Slot['status'], { label: string; badge: string; card: string }> = {
  available: { label: 'Open', badge: 'badge-green', card: 'border-slate-200 bg-white' },
  booked: { label: 'Booked', badge: 'badge-blue', card: 'border-sky-200 bg-sky-50/50' },
  blocked: { label: 'Blocked', badge: 'badge-red', card: 'border-rose-200 bg-rose-50/40' },
  maintenance: { label: 'Maintenance', badge: 'badge-amber', card: 'border-amber-200 bg-amber-50/40' },
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function AdminSlotsPage() {
  const toast = useToast()
  const { canManageVenue } = useAdminRole()
  const fieldsQuery = useAdminData<Field[]>('/api/fields?all=true')
  const fields = useMemo(() => fieldsQuery.data ?? [], [fieldsQuery.data])

  const [selectedFieldId, setSelectedFieldId] = useState('')
  const [date, setDate] = useState(() => venueNow().date)
  const today = venueNow().date
  const field = fields.find((f) => f.id === selectedFieldId) ?? fields[0]

  const slotsQuery = useAdminData<Slot[]>(field ? `/api/slots?field_id=${encodeURIComponent(field.id)}&date=${date}` : null)
  const slots = useMemo(() => slotsQuery.data ?? [], [slotsQuery.data])
  const slotsLoading = slotsQuery.loading

  const [busySlot, setBusySlot] = useState<string | null>(null)
  const [editing, setEditing] = useState<Slot | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const counts = useMemo(() => {
    const c = { available: 0, booked: 0, blocked: 0, maintenance: 0 }
    for (const s of slots) c[s.status]++
    return c
  }, [slots])

  /* ---------------- slot updates ---------------- */

  const putSlot = async (slot: Slot, changes: Partial<Pick<Slot, 'status' | 'price' | 'tier' | 'price_override'>>, success: string) => {
    setBusySlot(slot.start_time)
    try {
      await adminFetch('/api/slots', {
        method: 'PUT',
        body: {
          id: slot.id,
          field_id: slot.field_id,
          slot_date: slot.slot_date,
          start_time: slot.start_time,
          end_time: slot.end_time,
          price: slot.price,
          tier: slot.tier,
          ...changes,
        },
      })
      slotsQuery.setData((prev) => (prev ? prev.map((s) => (s.start_time === slot.start_time ? { ...s, ...changes } : s)) : prev))
      slotsQuery.reload()
      toast.success(success)
      return true
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the slot.'))
      slotsQuery.reload()
      return false
    } finally {
      setBusySlot(null)
    }
  }

  const toggleBlock = (slot: Slot) => {
    const closed = slot.status === 'blocked' || slot.status === 'maintenance'
    const next: Slot['status'] = closed ? 'available' : 'blocked'
    return putSlot(slot, { status: next }, closed ? `${formatSlotTime(slot.start_time)} reopened for booking.` : `${formatSlotTime(slot.start_time)} blocked.`)
  }

  const shiftDate = (days: number) => setDate((d) => addDaysToDateStr(d, days))

  /* ---------------- render ---------------- */

  const duration = field ? getSlotDuration(field) : 0
  const tiers = field?.tier_settings

  return (
    <div>
      <AdminHeader
        title="Time slots"
        subtitle="Every day runs non-stop in 1.5-hour slots from 12:00 AM. Block a slot, close it for maintenance or set a custom price."
        actions={
          canManageVenue && field ? (
            <button type="button" onClick={() => setSettingsOpen(true)} className="btn-primary">
              <Settings2 className="h-4 w-4" />
              Pricing
            </button>
          ) : undefined
        }
      />

      <PageBody>
        {fieldsQuery.error && <Alert tone="error">{fieldsQuery.error}</Alert>}
        {!canManageVenue && (
          <Alert tone="info">You can view the schedule. Only admins can block slots or change prices.</Alert>
        )}

        {fieldsQuery.loading && !fieldsQuery.data ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <SkeletonCards count={8} className="h-32" />
          </div>
        ) : !field ? (
          <div className="card">
            <EmptyState
              icon={Layers}
              title="No arenas yet"
              description="Create an arena first — its schedule appears here automatically."
              action={
                canManageVenue ? (
                  <Link href="/admin/fields/new" className="btn-primary btn-sm">
                    Add arena
                  </Link>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            {/* Controls */}
            <div className="card flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <label htmlFor="arena" className="text-sm font-medium text-slate-600">
                  Arena
                </label>
                <select id="arena" value={field.id} onChange={(e) => setSelectedFieldId(e.target.value)} className="input sm:w-72">
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                      {f.status !== 'active' ? ` (${f.status})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => shiftDate(-1)} className="btn-secondary px-2.5" aria-label="Previous day">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDate(today)}
                  className={date === today ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDate(addDaysToDateStr(today, 1))}
                  className={date === addDaysToDateStr(today, 1) ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                >
                  Tomorrow
                </button>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="input w-auto py-2"
                  aria-label="Date"
                />
                <button type="button" onClick={() => shiftDate(1)} className="btn-secondary px-2.5" aria-label="Next day">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {field.status !== 'active' && (
              <Alert tone="warning" title={`${field.name} is ${field.status}`}>
                Customers can&apos;t book it, so every slot shows as closed.{' '}
                {canManageVenue && (
                  <Link href={`/admin/fields/${field.id}`} className="font-semibold underline">
                    Change arena status
                  </Link>
                )}
              </Alert>
            )}

            {/* Pricing summary */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SummaryTile label="Slot length" value={`${duration} min`} hint="Open 24 hours · from 12:00 AM" />
              <SummaryTile
                label="Off peak"
                value={formatTaka(field.off_peak_price || Math.round(field.hourly_rate * 0.75))}
                hint={`Weekdays ${formatSlotTime(tiers?.off_peak?.start_time || '06:00')} – ${formatSlotTime(tiers?.off_peak?.end_time || '16:00')}`}
                tone="amber"
              />
              <SummaryTile label="On peak" value={formatTaka(field.on_peak_price || field.hourly_rate)} hint="All other times" tone="green" />
              <SummaryTile
                label="Super peak"
                value={formatTaka(field.super_peak_price || Math.round(field.hourly_rate * 1.25))}
                hint={`${(tiers?.super_peak?.weekend_days?.length ? tiers.super_peak.weekend_days : [5, 6]).map((d) => WEEKDAYS[d]).join(' & ')} from ${formatSlotTime(tiers?.super_peak?.start_time || '16:00')}`}
                tone="violet"
              />
            </div>

            {/* Schedule */}
            <section className="card overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                    <CalendarDays className="h-[18px] w-[18px] text-pitch-600" />
                    {formatDateStr(date)}
                    {date === today && <span className="badge-green">Today</span>}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {slotsLoading && !slotsQuery.data
                      ? 'Loading schedule…'
                      : `${slots.length} slots · ${counts.available} open · ${counts.booked} booked · ${counts.blocked + counts.maintenance} closed`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {(Object.keys(STATUS_META) as Slot['status'][]).map((s) => (
                    <span key={s} className={STATUS_META[s].badge}>
                      {STATUS_META[s].label}
                    </span>
                  ))}
                  <span className="badge-violet">Custom price</span>
                </div>
              </div>

              <div className="p-4 sm:p-6">
                {slotsQuery.error ? (
                  <Alert tone="error">
                    {slotsQuery.error}{' '}
                    <button type="button" onClick={slotsQuery.reload} className="font-semibold underline">
                      Try again
                    </button>
                  </Alert>
                ) : slotsLoading && !slotsQuery.data ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    <SkeletonCards count={8} className="h-36" />
                  </div>
                ) : slots.length === 0 ? (
                  <EmptyState icon={Clock} title="No sessions on this date" description="Check the arena's opening and closing hours." />
                ) : (
                  <div className={`grid grid-cols-1 gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${slotsLoading ? 'opacity-70' : ''}`}>
                    {slots.map((slot) => (
                      <SlotCard
                        key={slot.start_time}
                        slot={slot}
                        busy={busySlot === slot.start_time}
                        canEdit={canManageVenue}
                        onToggle={() => toggleBlock(slot)}
                        onEdit={() => setEditing(slot)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </PageBody>

      {field && editing && (
        <EditSlotModal
          key={`${editing.slot_date}-${editing.start_time}`}
          slot={editing}
          field={field}
          onClose={() => setEditing(null)}
          onSave={async (changes, message) => {
            const ok = await putSlot(editing, changes, message)
            if (ok) setEditing(null)
          }}
          saving={busySlot === editing.start_time}
        />
      )}

      {field && settingsOpen && (
        <SlotSettingsModal
          key={field.id}
          field={field}
          onClose={() => setSettingsOpen(false)}
          onSaved={(updated) => {
            fieldsQuery.setData((prev) => (prev ? prev.map((f) => (f.id === updated.id ? { ...f, ...updated } : f)) : prev))
            slotsQuery.reload()
            setSettingsOpen(false)
            toast.success(`Schedule & pricing saved for ${updated.name}. Future open slots now use the new settings.`)
          }}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function SummaryTile({ label, value, hint, tone = 'slate' }: { label: string; value: string; hint: string; tone?: 'slate' | 'amber' | 'green' | 'violet' }) {
  const toneClass = {
    slate: 'text-slate-900',
    amber: 'text-amber-700',
    green: 'text-pitch-700',
    violet: 'text-violet-700',
  }[tone]
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1 font-display text-xl font-bold ${toneClass}`}>{value}</p>
      <p className="mt-0.5 truncate text-xs text-slate-500" title={hint}>
        {hint}
      </p>
    </div>
  )
}

function SlotCard({
  slot,
  busy,
  canEdit,
  onToggle,
  onEdit,
}: {
  slot: Slot
  busy: boolean
  canEdit: boolean
  onToggle: () => void
  onEdit: () => void
}) {
  const meta = STATUS_META[slot.status]
  const tier = getTierBadgeInfo(slot.tier)
  const closed = slot.status === 'blocked' || slot.status === 'maintenance'

  return (
    <div className={`group relative flex flex-col rounded-xl border p-3.5 transition hover:shadow-[var(--shadow-soft)] ${meta.card} ${slot.is_past ? 'opacity-55' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            {formatSlotTime(slot.start_time)} <span className="font-normal text-slate-400">–</span> {formatSlotTime(slot.end_time)}
          </p>
          <span className={`mt-1 inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}>
            {tier.icon} {tier.label}
          </span>
        </div>
        <span className={meta.badge}>{slot.is_past && slot.status === 'available' ? 'Past' : meta.label}</span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className={`font-display text-lg font-bold ${slot.price_override ? 'text-violet-700' : 'text-slate-900'}`}>{formatTaka(slot.price)}</span>
        {slot.price_override && <span className="badge-violet">Custom</span>}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-3">
        {slot.status === 'booked' ? (
          <Link href="/admin/bookings" className="btn-ghost btn-sm text-sky-700">
            View bookings
          </Link>
        ) : canEdit ? (
          <>
            <button type="button" onClick={onToggle} disabled={busy} className={closed ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
              {busy ? <Spinner className="h-3.5 w-3.5" /> : closed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {closed ? 'Reopen' : 'Block'}
            </button>
            <button type="button" onClick={onEdit} disabled={busy} className="btn-ghost btn-sm">
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
          </>
        ) : (
          <span className="text-xs text-slate-400">View only</span>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function EditSlotModal({
  slot,
  field,
  onClose,
  onSave,
  saving,
}: {
  slot: Slot
  field: Field
  onClose: () => void
  onSave: (changes: Partial<Pick<Slot, 'status' | 'price' | 'tier' | 'price_override'>>, message: string) => void
  saving: boolean
}) {
  const automatic = determineSlotTier(slot.slot_date, timeToMinutes(slot.start_time), field)
  const [status, setStatus] = useState<Slot['status']>(slot.status === 'booked' ? 'available' : slot.status)
  const [price, setPrice] = useState(String(slot.price))
  const [tier, setTier] = useState<SlotTier>(slot.tier || automatic.tier)
  const [error, setError] = useState('')

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const priceNum = parseNumber(price)
    if (priceNum === null || priceNum < 0) {
      setError('Enter a price of 0 or more.')
      return
    }
    const isAutomatic = priceNum === automatic.price && tier === automatic.tier
    onSave(
      { status, price: priceNum, tier, price_override: !isAutomatic },
      isAutomatic ? 'Slot updated.' : `Custom price ${formatTaka(priceNum)} saved for ${formatSlotTime(slot.start_time)}.`
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={Pencil}
      title={`${formatSlotTime(slot.start_time)} – ${formatSlotTime(slot.end_time)}`}
      description={`${field.name} · ${formatDateStr(slot.slot_date)}`}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" form="edit-slot" disabled={saving} className="btn-primary">
            {saving && <Spinner />} Save slot
          </button>
        </>
      }
    >
      <form id="edit-slot" onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <span className="label">Availability</span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'available', label: 'Open', icon: Unlock },
                { value: 'blocked', label: 'Blocked', icon: Ban },
                { value: 'maintenance', label: 'Maintenance', icon: Wrench },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setStatus(value)}
                aria-pressed={status === value}
                className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-xs font-semibold transition ${
                  status === value ? 'border-pitch-500 bg-pitch-50 text-pitch-800 ring-2 ring-pitch-500/20' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Price (৳)" htmlFor="slot-price" error={error} hint={`Automatic price: ${formatTaka(automatic.price)}`}>
            <input
              id="slot-price"
              type="number"
              min={0}
              value={price}
              onChange={(e) => {
                setPrice(e.target.value)
                setError('')
              }}
              className="input"
            />
          </FormField>
          <FormField label="Tier label" htmlFor="slot-tier">
            <select id="slot-tier" value={tier} onChange={(e) => setTier(e.target.value as SlotTier)} className="input">
              <option value="off_peak">Off peak</option>
              <option value="on_peak">On peak</option>
              <option value="super_peak">Super peak</option>
            </select>
          </FormField>
        </div>

        {slot.price_override && (
          <div className="flex flex-col gap-3 rounded-xl bg-violet-50 p-3.5 ring-1 ring-violet-100 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-violet-900">
              This slot has a custom price. The automatic price is <strong>{formatTaka(automatic.price)}</strong>.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                onSave({ status, price: automatic.price, tier: automatic.tier, price_override: false }, 'Slot reset to the automatic price.')
              }
              className="btn-secondary btn-sm flex-shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset to automatic price
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */

function SlotSettingsModal({ field, onClose, onSaved }: { field: Field; onClose: () => void; onSaved: (f: Field) => void }) {
  const tiers = field.tier_settings
  const [offPrice, setOffPrice] = useState(String(field.off_peak_price ?? Math.round(field.hourly_rate * 0.75)))
  const [onPrice, setOnPrice] = useState(String(field.on_peak_price ?? field.hourly_rate))
  const [superPrice, setSuperPrice] = useState(String(field.super_peak_price ?? Math.round(field.hourly_rate * 1.25)))
  const [offStart, setOffStart] = useState(toTimeInputValue(tiers?.off_peak?.start_time, '06:00'))
  const [offEnd, setOffEnd] = useState(toTimeInputValue(tiers?.off_peak?.end_time, '16:00'))
  const [superStart, setSuperStart] = useState(toTimeInputValue(tiers?.super_peak?.start_time, '16:00'))
  const [superEnd, setSuperEnd] = useState(toTimeInputValue(tiers?.super_peak?.end_time, '00:00'))
  const [weekendDays, setWeekendDays] = useState<number[]>(tiers?.super_peak?.weekend_days?.length ? tiers.super_peak.weekend_days : [5, 6])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const toggleDay = (d: number) => setWeekendDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()))

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    const prices = [parseNumber(offPrice), parseNumber(onPrice), parseNumber(superPrice)]
    if (prices.some((p) => p === null || p < 0)) return setError('Prices must be 0 or more.')
    if (weekendDays.length === 0) return setError('Pick at least one super-peak day.')

    setSaving(true)
    try {
      const res = await adminFetch<{ success: boolean; field: Field }>('/api/slots', {
        method: 'POST',
        body: {
          action: 'save_slot_settings',
          field_id: field.id,
          off_peak_price: prices[0],
          on_peak_price: prices[1],
          super_peak_price: prices[2],
          tier_settings: {
            off_peak: { start_time: offStart, end_time: offEnd },
            on_peak: { start_time: offEnd, end_time: '24:00' },
            super_peak: { weekend_days: weekendDays, start_time: superStart, end_time: superEnd },
          },
        },
      })
      onSaved(res.field)
    } catch (err) {
      setError(errorMessage(err, 'Could not save settings.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={Settings2}
      title="Pricing"
      description={`${field.name} — applies to all future open slots`}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" form="slot-settings" disabled={saving} className="btn-primary">
            {saving && <Spinner />} Save settings
          </button>
        </>
      }
    >
      <form id="slot-settings" onSubmit={submit} className="space-y-6" noValidate>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-amber-50/60 p-4 ring-1 ring-amber-100">
            <p className="mb-3 text-sm font-semibold text-amber-800">☀️ Off peak · weekdays</p>
            <FormField label="Price (৳)" htmlFor="off-price">
              <input id="off-price" type="number" min={0} value={offPrice} onChange={(e) => setOffPrice(e.target.value)} className="input" />
            </FormField>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <FormField label="From" htmlFor="off-start">
                <input id="off-start" type="time" value={offStart} onChange={(e) => setOffStart(e.target.value)} className="input px-2" />
              </FormField>
              <FormField label="Until" htmlFor="off-end">
                <input id="off-end" type="time" value={offEnd} onChange={(e) => setOffEnd(e.target.value)} className="input px-2" />
              </FormField>
            </div>
          </div>
          <div className="rounded-2xl bg-pitch-50/60 p-4 ring-1 ring-pitch-100">
            <p className="mb-3 text-sm font-semibold text-pitch-800">⚡ On peak · everything else</p>
            <FormField label="Price (৳)" htmlFor="on-price">
              <input id="on-price" type="number" min={0} value={onPrice} onChange={(e) => setOnPrice(e.target.value)} className="input" />
            </FormField>
            <p className="mt-3 text-xs text-pitch-800/80">Applies outside the off-peak and super-peak windows.</p>
          </div>
          <div className="rounded-2xl bg-violet-50/60 p-4 ring-1 ring-violet-100">
            <p className="mb-3 text-sm font-semibold text-violet-800">🔥 Super peak · weekend</p>
            <FormField label="Price (৳)" htmlFor="super-price">
              <input id="super-price" type="number" min={0} value={superPrice} onChange={(e) => setSuperPrice(e.target.value)} className="input" />
            </FormField>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <FormField label="From" htmlFor="super-start">
                <input id="super-start" type="time" value={superStart} onChange={(e) => setSuperStart(e.target.value)} className="input px-2" />
              </FormField>
              <FormField label="Until" htmlFor="super-end">
                <input id="super-end" type="time" value={superEnd} onChange={(e) => setSuperEnd(e.target.value)} className="input px-2" />
              </FormField>
            </div>
          </div>
        </div>

        <div>
          <span className="label">Super-peak days</span>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((label, d) => (
              <button
                key={label}
                type="button"
                onClick={() => toggleDay(d)}
                aria-pressed={weekendDays.includes(d)}
                className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                  weekendDays.includes(d) ? 'border-violet-400 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <Alert tone="info">
          Saving applies the new prices to all future open slots. Booked, blocked and custom-priced slots are kept.
        </Alert>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Modal>
  )
}
