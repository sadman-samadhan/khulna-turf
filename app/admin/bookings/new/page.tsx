'use client'

import { useMemo, useRef, useState, type ReactNode, type SubmitEvent } from 'react'
import Link from 'next/link'
import {
  Banknote,
  CalendarPlus,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Layers,
  Phone,
  Smartphone,
  Sparkles,
  Store,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import SlotPicker from '@/components/SlotPicker'
import { ApiError, adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, FormField, PageBody, SkeletonCards, Spinner, parseNumber } from '@/components/admin/ui'
import { formatDateStr, shortRef } from '@/components/admin/format'
import { Booking, Customer, Field, Slot } from '@/types/turf'
import { formatSlotTime, formatTaka, isValidBdPhone, normalizePhone, timeToMinutes } from '@/utils/time'
import { SLOT_DURATION_MINUTES } from '@/utils/slotGenerator'

type PaymentOption = 'advance_cash' | 'full_cash' | 'manual_bkash' | 'unpaid'

const PAYMENT_OPTIONS: { value: PaymentOption; title: string; description: string; icon: typeof Wallet }[] = [
  { value: 'advance_cash', title: 'Advance paid in cash', description: 'Rest is collected on matchday', icon: Banknote },
  { value: 'full_cash', title: 'Fully paid', description: 'Whole amount collected now', icon: CheckCircle2 },
  { value: 'manual_bkash', title: 'Advance via bKash', description: 'Customer sent money to our bKash', icon: Smartphone },
  { value: 'unpaid', title: 'Not paid yet', description: 'Hold the slot, collect later', icon: Clock },
]

type FoundCustomer = Customer & { found: true }

export default function AdminNewBookingPage() {
  const toast = useToast()
  const fieldsQuery = useAdminData<Field[]>('/api/fields?all=true')
  const activeFields = useMemo(() => (fieldsQuery.data ?? []).filter((f) => f.status === 'active'), [fieldsQuery.data])

  const [selectedFieldId, setSelectedFieldId] = useState('')
  const [selectedSlots, setSelectedSlots] = useState<Slot[]>([])
  const [refreshKey, setRefreshKey] = useState(0)

  const [customerPhone, setCustomerPhone] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [source, setSource] = useState<'admin' | 'phone'>('admin')
  const [lookup, setLookup] = useState<{ status: 'idle' | 'loading' | 'found' | 'new'; customer?: FoundCustomer }>({ status: 'idle' })
  const lookupSeq = useRef(0)

  const [paymentOption, setPaymentOption] = useState<PaymentOption>('advance_cash')
  const [customTotal, setCustomTotal] = useState('')
  const [customAdvance, setCustomAdvance] = useState('')
  const [trxId, setTrxId] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [touched, setTouched] = useState(false)
  const [created, setCreated] = useState<Booking | null>(null)

  const field = activeFields.find((f) => f.id === selectedFieldId) ?? activeFields[0]

  /* ---------------- slot selection ---------------- */

  const handleToggleSlot = (slot: Slot) => {
    setFormError('')
    setSelectedSlots((prev) => {
      const exists = prev.some((s) => s.slot_date === slot.slot_date && s.start_time === slot.start_time)
      if (exists) return prev.filter((s) => !(s.slot_date === slot.slot_date && s.start_time === slot.start_time))
      // One booking = one date. Picking another date starts a fresh selection.
      if (prev.length > 0 && prev[0].slot_date !== slot.slot_date) return [slot]
      return [...prev, slot].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
    })
  }

  const changeField = (id: string) => {
    if (id === field?.id) return
    setSelectedFieldId(id)
    setSelectedSlots([])
    setCustomTotal('')
    setCustomAdvance('')
  }

  /* ---------------- customer lookup ---------------- */

  const handlePhoneChange = async (value: string) => {
    setCustomerPhone(value)
    if (!isValidBdPhone(value)) {
      setLookup({ status: 'idle' })
      return
    }
    const seq = ++lookupSeq.current
    setLookup({ status: 'loading' })
    try {
      const customer = await adminFetch<FoundCustomer>(`/api/customers?phone=${encodeURIComponent(normalizePhone(value))}`)
      if (seq !== lookupSeq.current) return
      if (customer?.found) {
        setLookup({ status: 'found', customer })
        setCustomerName((prev) => prev || customer.name || '')
        setCustomerEmail((prev) => prev || customer.email || '')
      } else {
        setLookup({ status: 'new' })
      }
    } catch {
      if (seq === lookupSeq.current) setLookup({ status: 'new' })
    }
  }

  /* ---------------- pricing ---------------- */

  const subtotal = selectedSlots.reduce((sum, s) => sum + Number(s.price || 0), 0)
  const customTotalNum = parseNumber(customTotal)
  const total = customTotalNum ?? subtotal
  const defaultAdvance = Math.min(Number(field?.advance_fee ?? 500), total)
  const customAdvanceNum = parseNumber(customAdvance)
  const advance = paymentOption === 'full_cash' ? total : (customAdvanceNum ?? defaultAdvance)
  const collectedNow = paymentOption === 'unpaid' ? 0 : advance
  const dueLater = Math.max(0, total - collectedNow)

  const errors = {
    slots: selectedSlots.length === 0 ? 'Pick at least one time slot.' : '',
    phone: !isValidBdPhone(customerPhone) ? 'Enter an 11-digit mobile number, e.g. 01712345678.' : '',
    name: !customerName.trim() ? 'Customer name is required.' : '',
    email: customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim()) ? 'Enter a valid email or leave it blank.' : '',
    total: customTotal.trim() !== '' && (customTotalNum === null || customTotalNum < 0) ? 'Total must be 0 or more.' : '',
    advance:
      paymentOption !== 'full_cash' && customAdvance.trim() !== ''
        ? customAdvanceNum === null || customAdvanceNum < 0
          ? 'Advance must be 0 or more.'
          : customAdvanceNum > total
            ? 'Advance cannot be more than the total.'
            : ''
        : '',
    trx: paymentOption === 'manual_bkash' && !trxId.trim() ? 'Enter the bKash TrxID for the record.' : '',
  }
  const firstError = Object.values(errors).find(Boolean)

  /* ---------------- submit ---------------- */

  const resetForm = () => {
    setSelectedSlots([])
    setCustomerPhone('')
    setCustomerName('')
    setCustomerEmail('')
    setNotes('')
    setLookup({ status: 'idle' })
    setPaymentOption('advance_cash')
    setCustomTotal('')
    setCustomAdvance('')
    setTrxId('')
    setTouched(false)
    setFormError('')
    setCreated(null)
    setRefreshKey((k) => k + 1)
  }

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched(true)
    setFormError('')
    if (!field) return
    if (firstError) {
      setFormError(firstError)
      return
    }

    setSubmitting(true)
    try {
      const booking = await adminFetch<Booking>('/api/bookings', {
        method: 'POST',
        body: {
          field_id: field.id,
          slots: selectedSlots.map((s) => ({ slot_date: s.slot_date, start_time: s.start_time })),
          customer_name: customerName.trim(),
          customer_phone: normalizePhone(customerPhone),
          customer_email: customerEmail.trim() || undefined,
          custom_total: customTotalNum ?? undefined,
          advance_amount: paymentOption !== 'full_cash' && customAdvanceNum !== null ? customAdvanceNum : undefined,
          payment_option: paymentOption,
          trx_id: paymentOption === 'manual_bkash' ? trxId.trim() : undefined,
          admin_notes: notes.trim() || undefined,
          source,
        },
      })
      setCreated(booking)
      toast.success(`Booking ${shortRef(booking.id)} created for ${booking.customer_name}.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setFormError(errorMessage(err, 'Could not create the booking.'))
      if (err instanceof ApiError && err.status === 409) {
        // Someone else took a slot — reload availability and drop the stale selection
        setSelectedSlots([])
        setRefreshKey((k) => k + 1)
      }
    } finally {
      setSubmitting(false)
    }
  }

  /* ---------------- render ---------------- */

  const header = (
    <AdminHeader
      title="New booking"
      subtitle="Record a walk-in or phone reservation. Prices come from the live schedule and the slot is reserved instantly."
      back={{ href: '/admin/bookings', label: 'All bookings' }}
    />
  )

  if (created) {
    return (
      <div>
        {header}
        <PageBody className="max-w-3xl">
          <div className="card animate-scale-in p-6 text-center sm:p-10">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-pitch-100 text-pitch-700">
              <CheckCircle2 className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-xl font-bold text-slate-900">Booking confirmed</h2>
            <p className="mt-1 text-sm text-slate-500">
              {shortRef(created.id)} · {created.customer_name} · {created.customer_phone}
            </p>
            <div className="mx-auto mt-6 max-w-sm space-y-2 rounded-2xl bg-slate-50 p-4 text-left text-sm ring-1 ring-slate-100">
              <SummaryRow label="Arena">{created.field?.name || field?.name}</SummaryRow>
              <SummaryRow label="Date">{formatDateStr(created.booking_date)}</SummaryRow>
              <SummaryRow label="Time">
                {formatSlotTime(created.start_time)} – {formatSlotTime(created.end_time)}
              </SummaryRow>
              <SummaryRow label="Total">{formatTaka(created.total_price)}</SummaryRow>
              <SummaryRow label="Due at venue">
                <span className={Number(created.remaining_amount) > 0 || !created.advance_paid ? 'text-amber-700' : 'text-pitch-700'}>
                  {formatTaka(Number(created.remaining_amount || 0) + (created.advance_paid ? 0 : Number(created.advance_fee || 0)))}
                </span>
              </SummaryRow>
            </div>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <button type="button" onClick={resetForm} className="btn-primary">
                <CalendarPlus className="h-4 w-4" /> Create another
              </button>
              <Link href="/admin/bookings" className="btn-secondary">
                View all bookings
              </Link>
            </div>
          </div>
        </PageBody>
      </div>
    )
  }

  return (
    <div>
      {header}
      <PageBody>
        {fieldsQuery.error && <Alert tone="error">{fieldsQuery.error}</Alert>}

        {fieldsQuery.loading && !fieldsQuery.data ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <SkeletonCards count={1} className="h-24" />
              <SkeletonCards count={1} className="h-96" />
            </div>
            <div className="lg:col-span-5">
              <SkeletonCards count={1} className="h-[520px]" />
            </div>
          </div>
        ) : !field ? (
          <div className="card">
            <EmptyState
              icon={Layers}
              title="No arenas are accepting bookings"
              description="Add an arena or set an existing one to Active before taking bookings."
              action={
                <Link href="/admin/fields" className="btn-primary btn-sm">
                  Manage arenas
                </Link>
              }
            />
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-12">
            {/* Left: arena + slots */}
            <div className="space-y-6 lg:col-span-7">
              <section className="card p-5 sm:p-6">
                <StepTitle step={1} title="Choose arena" />
                <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {activeFields.map((f) => {
                    const active = f.id === field.id
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => changeField(f.id)}
                        aria-pressed={active}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          active
                            ? 'border-pitch-500 bg-pitch-50 ring-2 ring-pitch-500/20'
                            : 'border-slate-200 bg-white hover:border-pitch-300 hover:bg-pitch-50/40'
                        }`}
                      >
                        <span className="block text-sm font-semibold text-slate-900">{f.name}</span>
                        <span className="mt-0.5 block text-xs capitalize text-slate-500">
                          {f.sport_type} · {SLOT_DURATION_MINUTES} min slots
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">Advance {formatTaka(f.advance_fee ?? 500)}</span>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className={`card p-5 sm:p-6 ${touched && errors.slots ? 'ring-2 ring-rose-200' : ''}`}>
                <StepTitle step={2} title="Pick date & time" hint="Select one or more back-to-back sessions on the same day." />
                <SlotPicker
                  field={field}
                  selectedSlots={selectedSlots}
                  onToggleSlot={handleToggleSlot}
                  allowPast
                  refreshKey={refreshKey}
                  onDateChange={() => setSelectedSlots([])}
                />
                {touched && errors.slots && <p className="mt-3 text-sm font-medium text-rose-600">{errors.slots}</p>}
              </section>
            </div>

            {/* Right: customer + payment */}
            <div className="space-y-6 lg:col-span-5">
              <section className="card space-y-4 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <StepTitle step={3} title="Customer" className="mb-0" />
                  <div className="inline-flex rounded-xl bg-slate-100 p-1">
                    {(
                      [
                        { value: 'admin', label: 'Walk-in', icon: Store },
                        { value: 'phone', label: 'Phone', icon: Phone },
                      ] as const
                    ).map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setSource(value)}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          source === value ? 'bg-white text-pitch-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <FormField label="Mobile number" required htmlFor="phone" error={touched ? errors.phone : ''}>
                  <div className="relative">
                    <input
                      id="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="01XXXXXXXXX"
                      value={customerPhone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      className="input pr-10 font-mono"
                    />
                    {lookup.status === 'loading' && <Spinner className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />}
                  </div>
                </FormField>

                {lookup.status === 'found' && lookup.customer && (
                  <div className="flex animate-fade-in items-start gap-3 rounded-xl bg-pitch-50 p-3 ring-1 ring-pitch-100">
                    <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-pitch-600" />
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-pitch-900">Returning player: {lookup.customer.name}</p>
                      <p className="text-xs text-pitch-800">
                        {lookup.customer.total_bookings || 0} booking{lookup.customer.total_bookings === 1 ? '' : 's'} · {formatTaka(lookup.customer.total_spent)} spent
                        {lookup.customer.last_booking_date && <> · last on {formatDateStr(lookup.customer.last_booking_date)}</>}
                      </p>
                      {(lookup.customer.tags?.length || lookup.customer.notes) && (
                        <p className="mt-1 text-xs text-pitch-800">
                          {lookup.customer.tags?.map((t) => (
                            <span key={t} className="mr-1 badge-green">
                              {t}
                            </span>
                          ))}
                          {lookup.customer.notes}
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {lookup.status === 'new' && <p className="-mt-2 text-xs text-slate-500">New customer — a profile will be created automatically.</p>}

                <FormField label="Name" required htmlFor="name" error={touched ? errors.name : ''}>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="name"
                      type="text"
                      placeholder="e.g. Asif Mahmud"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="input pl-10"
                    />
                  </div>
                </FormField>

                <FormField label="Email" hint="Optional" htmlFor="email" error={touched ? errors.email : ''}>
                  <input
                    id="email"
                    type="email"
                    placeholder="customer@example.com"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="input"
                  />
                </FormField>

                <FormField label="Internal note" hint="Only staff can see this" htmlFor="notes">
                  <input
                    id="notes"
                    type="text"
                    placeholder="e.g. Office team, bringing own ball"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="input"
                  />
                </FormField>
              </section>

              <section className="card space-y-4 p-5 sm:p-6">
                <StepTitle step={4} title="Payment" className="mb-0" />
                <div className="grid gap-2 sm:grid-cols-2">
                  {PAYMENT_OPTIONS.map(({ value, title, description, icon: Icon }) => {
                    const active = paymentOption === value
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setPaymentOption(value)}
                        aria-pressed={active}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                          active ? 'border-pitch-500 bg-pitch-50 ring-2 ring-pitch-500/20' : 'border-slate-200 hover:border-pitch-300'
                        }`}
                      >
                        <Icon className={`mt-0.5 h-4 w-4 flex-shrink-0 ${active ? 'text-pitch-600' : 'text-slate-400'}`} />
                        <span>
                          <span className="block text-sm font-semibold text-slate-900">{title}</span>
                          <span className="block text-xs text-slate-500">{description}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>

                {paymentOption === 'manual_bkash' && (
                  <FormField label="bKash TrxID" required htmlFor="trx" error={touched ? errors.trx : ''}>
                    <input
                      id="trx"
                      type="text"
                      placeholder="e.g. 9B47X12ABC"
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                      className="input font-mono uppercase"
                    />
                  </FormField>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Custom total" hint={`Leave blank for ${formatTaka(subtotal)}`} htmlFor="custom-total" error={errors.total}>
                    <input
                      id="custom-total"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      placeholder={String(subtotal)}
                      value={customTotal}
                      onChange={(e) => setCustomTotal(e.target.value)}
                      className="input"
                    />
                  </FormField>
                  {paymentOption !== 'full_cash' && (
                    <FormField label="Advance amount" hint={`Default ${formatTaka(defaultAdvance)}`} htmlFor="custom-advance" error={errors.advance}>
                      <input
                        id="custom-advance"
                        type="number"
                        min={0}
                        inputMode="numeric"
                        placeholder={String(defaultAdvance)}
                        value={customAdvance}
                        onChange={(e) => setCustomAdvance(e.target.value)}
                        className="input"
                      />
                    </FormField>
                  )}
                </div>
              </section>

              {/* Summary */}
              <section className="card overflow-hidden lg:sticky lg:top-6">
                <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                    <CircleDollarSign className="h-[18px] w-[18px] text-pitch-600" /> Summary
                  </h2>
                </div>
                <div className="space-y-3 px-5 py-4 sm:px-6">
                  {selectedSlots.length === 0 ? (
                    <p className="text-sm text-slate-500">No slots selected yet.</p>
                  ) : (
                    <>
                      <p className="text-sm font-medium text-slate-900">
                        {field.name} · {formatDateStr(selectedSlots[0].slot_date)}
                      </p>
                      <ul className="space-y-1.5">
                        {selectedSlots.map((s) => (
                          <li key={s.start_time} className="flex items-center justify-between gap-2 text-sm">
                            <span className="flex items-center gap-2 text-slate-600">
                              <button
                                type="button"
                                onClick={() => handleToggleSlot(s)}
                                className="rounded p-0.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Remove ${formatSlotTime(s.start_time)}`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                              {formatSlotTime(s.start_time)} – {formatSlotTime(s.end_time)}
                              {s.is_past && <span className="badge-slate">started</span>}
                            </span>
                            <span className="font-medium text-slate-900">{formatTaka(s.price)}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}

                  <div className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                    <SummaryRow label="Schedule price">{formatTaka(subtotal)}</SummaryRow>
                    {customTotalNum !== null && customTotalNum !== subtotal && (
                      <SummaryRow label="Custom total">
                        <span className="text-violet-700">{formatTaka(total)}</span>
                      </SummaryRow>
                    )}
                    <SummaryRow label={paymentOption === 'unpaid' ? 'Advance (unpaid)' : paymentOption === 'full_cash' ? 'Paid now' : 'Advance paid now'}>
                      {formatTaka(advance)}
                    </SummaryRow>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-100">
                    <span className="text-sm font-semibold text-slate-700">Due at venue</span>
                    <span className={`font-display text-xl font-bold ${dueLater > 0 ? 'text-amber-600' : 'text-pitch-700'}`}>
                      {dueLater > 0 ? formatTaka(dueLater) : 'Nothing'}
                    </span>
                  </div>

                  {formError && (
                    <Alert tone="error" onDismiss={() => setFormError('')}>
                      {formError}
                    </Alert>
                  )}

                  <button type="submit" disabled={submitting} className="btn-primary btn-lg w-full">
                    {submitting ? (
                      <>
                        <Spinner /> Reserving…
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-5 w-5" /> Confirm booking · {formatTaka(total)}
                      </>
                    )}
                  </button>
                </div>
              </section>
            </div>
          </form>
        )}
      </PageBody>
    </div>
  )
}

function StepTitle({ step, title, hint, className = 'mb-4' }: { step: number; title: string; hint?: string; className?: string }) {
  return (
    <div className={className}>
      <h2 className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-pitch-600 text-xs font-bold text-white">{step}</span>
        {title}
      </h2>
      {hint && <p className="mt-1 pl-[34px] text-sm text-slate-500">{hint}</p>}
    </div>
  )
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-900">{children}</span>
    </div>
  )
}
