'use client'

import { useRef, useState } from 'react'
import { AlertCircle, Banknote, CheckCircle2, CreditCard, Loader2, Lock, Smartphone, Sparkles, Tag, X } from 'lucide-react'
import BkashPersonalModal from '@/components/BkashPersonalModal'
import { PublicTurfSettings } from '@/types/settings'
import { isValidBdPhone, normalizePhone } from '@/utils/time'
import { SITE } from '@/utils/site'

type Method = 'BKASH' | 'BKASH_PERSONAL' | 'CASH'

export interface CheckoutLine {
  label: string
  sub?: string
  amount: number
}

interface CheckoutPanelProps {
  settings: PublicTurfSettings
  lines: CheckoutLine[]
  grossTotal: number
  advanceFee: number
  couponFieldId?: string
  /** null when ready, otherwise the reason the booking can't be submitted yet */
  blockedReason: string | null
  /** Booking-specific part of the request body (field_id / combo_offer_id + slots) */
  buildPayload: () => Record<string, unknown>
  /** Called when the server says a slot was taken in the meantime */
  onConflict: () => void
}

export default function CheckoutPanel({
  settings,
  lines,
  grossTotal,
  advanceFee,
  couponFieldId,
  blockedReason,
  buildPayload,
  onConflict,
}: CheckoutPanelProps) {
  const methods: { key: Method; title: string; text: string; icon: typeof CreditCard }[] = []
  if (settings.bkash_enabled && settings.bkash_gateway_ready) {
    methods.push({ key: 'BKASH', title: 'bKash online', text: 'Pay the advance on the secure bKash page', icon: CreditCard })
  }
  if (settings.bkash_personal_enabled && settings.bkash_personal_number) {
    methods.push({ key: 'BKASH_PERSONAL', title: 'bKash Send Money', text: `Send to ${settings.bkash_personal_number} and enter the TrxID`, icon: Smartphone })
  }
  if (settings.cash_on_arrival_enabled) {
    methods.push({ key: 'CASH', title: 'Pay at the venue', text: 'Reserve now, pay in cash at the counter', icon: Banknote })
  }

  const [method, setMethod] = useState<Method | null>(methods[0]?.key || null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [returning, setReturning] = useState<string | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const lastLookup = useRef('')

  const [couponInput, setCouponInput] = useState('')
  const [coupon, setCoupon] = useState<{ code: string; discount: number; forAmount: number } | null>(null)
  const [couponMsg, setCouponMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [checkingCoupon, setCheckingCoupon] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)

  // A coupon is only valid for the amount it was checked against
  const activeCoupon = coupon && coupon.forAmount === grossTotal ? coupon : null
  const discount = activeCoupon?.discount || 0
  const netTotal = Math.max(0, grossTotal - discount)
  const advance = grossTotal > 0 ? Math.min(Math.max(0, advanceFee), netTotal) : 0
  const remaining = Math.max(0, netTotal - advance)

  const shownCouponMsg =
    coupon && !activeCoupon ? { text: 'Your selection changed — please apply the coupon again.', error: true } : couponMsg

  const lookupPhone = async (value: string) => {
    const clean = normalizePhone(value)
    if (!isValidBdPhone(clean) || lastLookup.current === clean) return
    lastLookup.current = clean
    setLookingUp(true)
    try {
      const res = await fetch(`/api/customers?phone=${clean}`)
      if (res.ok) {
        const data = await res.json()
        if (data?.name) {
          setReturning(data.name)
          setName((prev) => prev || data.name)
        }
      } else {
        setReturning(null)
      }
    } catch {
      /* lookup is optional */
    } finally {
      setLookingUp(false)
    }
  }

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase()
    if (!code || grossTotal <= 0) return
    setCheckingCoupon(true)
    setCouponMsg(null)
    try {
      const params = new URLSearchParams({ code, amount: String(grossTotal) })
      if (couponFieldId) params.set('field_id', couponFieldId)
      const res = await fetch(`/api/coupons?${params}`)
      const data = await res.json()
      if (res.ok && data.valid) {
        setCoupon({ code, discount: data.discount_amount, forAmount: grossTotal })
        setCouponMsg({ text: `${code} applied — you save ৳${Number(data.discount_amount).toLocaleString()}`, error: false })
      } else {
        setCoupon(null)
        setCouponMsg({ text: data.message || 'Invalid coupon code.', error: true })
      }
    } catch {
      setCouponMsg({ text: 'Could not check the coupon. Try again.', error: true })
    } finally {
      setCheckingCoupon(false)
    }
  }

  const submit = async (senderNumber = '', transactionId = '') => {
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/bkash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildPayload(),
          customer_name: name.trim(),
          customer_phone: normalizePhone(phone),
          customer_email: email.trim() || null,
          notes: notes.trim() || null,
          coupon_code: activeCoupon?.code || null,
          payment_method: method,
          sender_number: senderNumber,
          transaction_id: transactionId,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.checkoutUrl) {
        if (res.status === 409) onConflict()
        throw new Error(data.error || 'Booking failed. Please try again.')
      }
      window.location.href = data.checkoutUrl
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed. Please try again.')
      setSubmitting(false)
      setModalOpen(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (blockedReason) return setError(blockedReason)
    if (!name.trim()) return setError('Please enter your name.')
    if (!isValidBdPhone(phone)) return setError('Please enter a valid 11-digit mobile number (01XXXXXXXXX).')
    if (!method) return setError(`Online payment is unavailable right now. Please call ${SITE.phone} to book.`)
    if (method === 'BKASH_PERSONAL') return setModalOpen(true)
    submit()
  }

  const ctaLabel =
    method === 'CASH' ? 'Reserve now' : method === 'BKASH_PERSONAL' ? `Send ৳${advance.toLocaleString()} & confirm` : `Pay ৳${advance.toLocaleString()} advance`

  return (
    <>
      <BkashPersonalModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={(sender, trx) => submit(sender, trx)}
        advanceAmount={advance}
        remainingAmount={remaining}
        personalNumber={settings.bkash_personal_number}
        accountName={settings.bkash_personal_name}
        qrUrl={settings.bkash_personal_qr_url || undefined}
        isLoading={submitting}
      />

      <form onSubmit={handleSubmit} className="card space-y-6 p-5 sm:p-6" noValidate>
        {/* Details */}
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-pitch-600 text-sm text-white">2</span>
            Your details
          </h2>
          {returning && (
            <p className="flex animate-fade-in items-center gap-2 rounded-xl bg-pitch-50 px-3.5 py-2.5 text-sm text-pitch-800">
              <Sparkles className="h-4 w-4" /> Welcome back, {returning}!
            </p>
          )}
          <div>
            <label className="label" htmlFor="ck-phone">
              Mobile number {lookingUp && <Loader2 className="ml-1 inline h-3.5 w-3.5 animate-spin text-slate-400" />}
            </label>
            <input
              id="ck-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                if (normalizePhone(e.target.value).length === 11) lookupPhone(e.target.value)
              }}
              onBlur={() => lookupPhone(phone)}
              className="input font-mono"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ck-name">Name</label>
              <input id="ck-name" autoComplete="name" placeholder="Team captain's name" value={name} onChange={(e) => setName(e.target.value)} className="input" maxLength={80} />
            </div>
            <div>
              <label className="label" htmlFor="ck-email">Email <span className="font-normal text-slate-400">(optional)</span></label>
              <input id="ck-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="ck-notes">Team name / notes <span className="font-normal text-slate-400">(optional)</span></label>
            <input id="ck-notes" placeholder="e.g. Sonadanga Strikers" value={notes} onChange={(e) => setNotes(e.target.value)} className="input" maxLength={200} />
          </div>
        </section>

        {/* Payment */}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-pitch-600 text-sm text-white">3</span>
            Payment
          </h2>
          {methods.length === 0 ? (
            <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
              Online booking is paused right now. Please call <a href={SITE.phoneHref} className="font-semibold underline">{SITE.phone}</a> to reserve.
            </p>
          ) : (
            <div className="grid gap-2.5">
              {methods.map(({ key, title, text, icon: Icon }) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition ${
                    method === key ? 'border-pitch-500 bg-pitch-50/60 ring-4 ring-pitch-500/10' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input type="radio" name="payment" className="sr-only" checked={method === key} onChange={() => setMethod(key)} />
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${key === 'CASH' ? 'bg-pitch-100 text-pitch-700' : 'bg-pink-50 text-[#e2136e]'}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-semibold text-slate-900">{title}</span>
                    <span className="block text-xs text-slate-500">{text}</span>
                  </span>
                  <span className={`h-5 w-5 rounded-full border-2 transition ${method === key ? 'border-pitch-600 bg-pitch-600 shadow-[inset_0_0_0_3px_white]' : 'border-slate-300'}`} />
                </label>
              ))}
            </div>
          )}
        </section>

        {/* Coupon */}
        <section>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                placeholder="Coupon code"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), applyCoupon())}
                className="input pl-10 font-mono uppercase"
              />
            </div>
            {activeCoupon ? (
              <button type="button" onClick={() => { setCoupon(null); setCouponMsg(null); setCouponInput('') }} className="btn-secondary">
                <X className="h-4 w-4" /> Remove
              </button>
            ) : (
              <button type="button" onClick={applyCoupon} disabled={checkingCoupon || !couponInput.trim() || grossTotal <= 0} className="btn-secondary">
                {checkingCoupon ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Apply'}
              </button>
            )}
          </div>
          {shownCouponMsg && (
            <p className={`mt-2 flex items-center gap-1.5 text-sm ${shownCouponMsg.error ? 'text-rose-600' : 'text-pitch-700'}`}>
              {shownCouponMsg.error ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {shownCouponMsg.text}
            </p>
          )}
        </section>

        {/* Summary */}
        <section className="rounded-2xl bg-slate-50 p-4">
          {lines.length === 0 ? (
            <p className="text-sm text-slate-500">No slots selected yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-slate-600">
                    {l.label}
                    {l.sub && <span className="block text-xs text-slate-400">{l.sub}</span>}
                  </span>
                  <span className="font-medium text-slate-900">৳{l.amount.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
          {discount > 0 && (
            <p className="mt-2 flex justify-between text-sm font-medium text-pitch-700">
              <span>Coupon {activeCoupon?.code}</span>
              <span>−৳{discount.toLocaleString()}</span>
            </p>
          )}
          <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3">
            <p className="flex justify-between font-semibold text-slate-900">
              <span>Total</span>
              <span>৳{netTotal.toLocaleString()}</span>
            </p>
            {method !== 'CASH' && (
              <p className="flex justify-between text-sm">
                <span className="text-slate-600">{settings.advance_booking_fee_label || 'Advance now'}</span>
                <span className="font-semibold text-[#e2136e]">৳{advance.toLocaleString()}</span>
              </p>
            )}
            <p className="flex justify-between text-sm">
              <span className="text-slate-600">Pay at the counter</span>
              <span className="font-semibold text-slate-900">৳{(method === 'CASH' ? netTotal : remaining).toLocaleString()}</span>
            </p>
          </div>
        </section>

        {error && (
          <p className="flex animate-fade-in items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        <button type="submit" disabled={submitting || methods.length === 0} className="btn-primary btn-lg w-full">
          {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
          {submitting ? 'Reserving your slot…' : blockedReason ? 'Select your slots first' : ctaLabel}
        </button>
        <p className="text-center text-xs text-slate-500">
          Slots are held for {method === 'BKASH' ? '15 minutes while you pay' : 'you as soon as you submit'}. By booking you agree to the arena rules.
        </p>
      </form>
    </>
  )
}
