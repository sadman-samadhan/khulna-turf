'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { Booking } from '@/types/turf'
import { formatSlotTime } from '@/utils/time'
import { SITE } from '@/utils/site'
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Hourglass,
  Loader2,
  MapPin,
  Printer,
  Share2,
  XCircle,
  Copy,
  Check,
} from 'lucide-react'

type PublicBooking = Booking & { field?: { name: string; sport_type: string } }

function statusView(b: PublicBooking) {
  if (b.status === 'cancelled') {
    return {
      tone: 'red' as const,
      icon: XCircle,
      eyebrow: 'Booking cancelled',
      title: 'This booking is no longer active',
      text: 'The slot has been released. If you believe this is a mistake, please contact us.',
    }
  }
  if (b.payment_status === 'Pending Verification') {
    return {
      tone: 'amber' as const,
      icon: Hourglass,
      eyebrow: 'Slot reserved — payment being verified',
      title: 'Almost there!',
      text: 'We have reserved your slot and are verifying your bKash Send Money payment. You will be contacted if anything is wrong.',
    }
  }
  if (b.payment_method === 'CASH' && !b.advance_paid) {
    return {
      tone: 'green' as const,
      icon: CheckCircle2,
      eyebrow: 'Booking confirmed',
      title: 'See you on the pitch!',
      text: 'Your slot is reserved. Please pay at the counter when you arrive.',
    }
  }
  if (b.status === 'pending') {
    return {
      tone: 'amber' as const,
      icon: Clock,
      eyebrow: 'Waiting for payment',
      title: 'Payment not completed yet',
      text: 'Complete the bKash payment to confirm this slot. Unpaid holds are released after 15 minutes.',
    }
  }
  return {
    tone: 'green' as const,
    icon: CheckCircle2,
    eyebrow: 'Booking confirmed',
    title: 'You are all set!',
    text: 'Your advance has been received. See you on match day!',
  }
}

function downloadIcs(b: PublicBooking) {
  const dt = (date: string, time: string) => {
    const [h, m] = time.split(':')
    const hour = Number(h) === 24 ? '23' : h
    const minute = Number(h) === 24 ? '59' : m
    return `${date.replace(/-/g, '')}T${hour}${minute}00`
  }
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Khulna Turf//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${b.id}@khulnaturf`,
    `DTSTART;TZID=Asia/Dhaka:${dt(b.booking_date, b.start_time)}`,
    `DTEND;TZID=Asia/Dhaka:${dt(b.booking_date, b.end_time)}`,
    `SUMMARY:${b.field?.name || 'Khulna Turf'} booking`,
    `LOCATION:${SITE.address}`,
    `DESCRIPTION:Booking #${b.id.slice(0, 8).toUpperCase()}. Please arrive 10 minutes early.`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `khulna-turf-${b.booking_date}.ics`
  a.click()
  URL.revokeObjectURL(url)
}

function ConfirmationContent() {
  const searchParams = useSearchParams()
  const bookingId = searchParams.get('booking_id')
  const [booking, setBooking] = useState<PublicBooking | null>(null)
  const [loading, setLoading] = useState(!!bookingId)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!bookingId) return
    fetch(`/api/bookings?id=${encodeURIComponent(bookingId)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setBooking(data))
      .catch(() => setBooking(null))
      .finally(() => setLoading(false))
  }, [bookingId])

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-pitch-600" /> Loading your booking…
      </div>
    )
  }

  if (!booking) {
    return (
      <div className="container-page py-20">
        <div className="card mx-auto max-w-md p-10 text-center">
          <XCircle className="mx-auto h-10 w-10 text-slate-300" />
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Booking not found</h1>
          <p className="mt-2 text-slate-600">We couldn&apos;t find this booking. Please check the link or call {SITE.phone}.</p>
          <Link href="/fields" className="btn-primary mt-6">Book a slot</Link>
        </div>
      </div>
    )
  }

  const view = statusView(booking)
  const ref = booking.id.slice(0, 8).toUpperCase()
  const advance = Number(booking.advance_fee || 0)
  const total = Number(booking.total_price || 0)
  // Cash bookings pay everything at the venue; otherwise only the balance after the advance
  const remaining = booking.payment_method === 'CASH' && !booking.advance_paid ? total : Number(booking.remaining_amount || 0)
  const trx = booking.payment_details?.trx_id
  const date = new Date(`${booking.booking_date}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const slots = (booking.payment_details?.slots as { start_time: string; end_time: string }[] | undefined) || []
  const timeText = slots.length
    ? slots.map((s) => `${formatSlotTime(s.start_time)} – ${formatSlotTime(s.end_time)}`).join(', ')
    : `${formatSlotTime(booking.start_time)} – ${formatSlotTime(booking.end_time)}`

  const toneClasses = {
    green: 'bg-pitch-50 text-pitch-600 ring-pitch-200',
    amber: 'bg-amber-50 text-amber-600 ring-amber-200',
    red: 'bg-rose-50 text-rose-600 ring-rose-200',
  }[view.tone]

  const shareText = [
    `Khulna Turf booking #${ref}`,
    `${booking.field?.name || 'Arena'} — ${date}`,
    `Time: ${timeText}`,
    booking.advance_paid ? `Advance paid: ৳${advance.toLocaleString()}` : '',
    `Pay at counter: ৳${remaining.toLocaleString()}`,
    `Location: ${SITE.address}`,
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <div className="container-page py-10 sm:py-16">
      <div className="mx-auto max-w-2xl animate-fade-up">
        <div className="card overflow-hidden">
          <div className="p-8 text-center sm:p-10">
            <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ring-1 ${toneClasses}`}>
              <view.icon className="h-8 w-8" />
            </span>
            <p className="mt-4 text-sm font-semibold uppercase tracking-wider text-slate-500">{view.eyebrow}</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">{view.title}</h1>
            <p className="mx-auto mt-2 max-w-md text-slate-600">{view.text}</p>
          </div>

          <div className="relative border-t-2 border-dashed border-slate-200 bg-slate-50/60 p-6 sm:p-8">
            <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-canvas" />
            <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-canvas" />

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Booking reference</p>
                <p className="font-mono text-lg font-bold text-slate-900">#{ref}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(ref)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1500)
                }}
                className="btn-secondary btn-sm no-print"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-pitch-600" /> : <Copy className="h-3.5 w-3.5" />} {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Arena</dt>
                <dd className="font-semibold text-slate-900">{booking.field?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Name</dt>
                <dd className="font-semibold text-slate-900">{booking.customer_name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Date</dt>
                <dd className="font-semibold text-slate-900">{date}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Time</dt>
                <dd className="font-semibold text-pitch-700">{timeText}</dd>
              </div>
            </dl>

            <div className="mt-6 space-y-2 rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200">
              {Number(booking.discount_amount) > 0 && (
                <p className="flex justify-between text-pitch-700">
                  <span>Coupon {booking.coupon_code}</span>
                  <span>−৳{Number(booking.discount_amount).toLocaleString()}</span>
                </p>
              )}
              <p className="flex justify-between">
                <span className="text-slate-600">Total</span>
                <span className="font-semibold text-slate-900">৳{total.toLocaleString()}</span>
              </p>
              {booking.payment_method !== 'CASH' && (
                <p className="flex justify-between">
                  <span className="text-slate-600">Advance {booking.advance_paid ? 'paid' : booking.payment_status === 'Pending Verification' ? '(verifying)' : '(unpaid)'}</span>
                  <span className={`font-semibold ${booking.advance_paid ? 'text-pitch-700' : 'text-amber-600'}`}>৳{advance.toLocaleString()}</span>
                </p>
              )}
              {trx && (
                <p className="flex justify-between text-xs text-slate-500">
                  <span>bKash TrxID</span>
                  <span className="font-mono">{String(trx)}</span>
                </p>
              )}
              {booking.status !== 'cancelled' && (
                <p className="flex justify-between border-t border-slate-100 pt-2 font-semibold">
                  <span className="text-slate-900">Pay at the counter</span>
                  <span className="text-slate-900">৳{remaining.toLocaleString()}</span>
                </p>
              )}
            </div>

            <a href={SITE.mapsUrl} target="_blank" rel="noreferrer" className="mt-4 flex items-start gap-2.5 rounded-2xl p-2 text-sm text-slate-600 hover:bg-white">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-pitch-600" />
              <span>
                {SITE.address}
                <span className="block text-xs text-slate-500">Please arrive 10 minutes before your slot.</span>
              </span>
            </a>
          </div>
        </div>

        <div className="no-print mt-5 grid gap-2 sm:grid-cols-4">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noreferrer"
            className="btn-primary sm:col-span-2"
          >
            <Share2 className="h-4 w-4" /> Share on WhatsApp
          </a>
          {booking.status !== 'cancelled' && (
            <button type="button" onClick={() => downloadIcs(booking)} className="btn-secondary">
              <CalendarPlus className="h-4 w-4" /> Calendar
            </button>
          )}
          <button type="button" onClick={() => window.print()} className="btn-secondary">
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
        <div className="no-print mt-3 text-center">
          <Link href="/" className="btn-ghost btn-sm">Back to home</Link>
        </div>
      </div>
    </div>
  )
}

export default function BookingConfirmationPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="flex min-h-[50vh] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-pitch-600" />
            </div>
          }
        >
          <ConfirmationContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  )
}
