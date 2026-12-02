'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { AlertTriangle, Loader2, Phone, RefreshCw } from 'lucide-react'
import { SITE } from '@/utils/site'

const REASONS: Record<string, string> = {
  PaymentCancelled: 'You cancelled the bKash payment, so nothing was charged. Your slot has been released.',
  PaymentFailed: 'bKash could not complete the payment, so nothing was charged. Your slot has been released.',
  SlotExpired:
    'Your payment arrived after the 15-minute hold expired and the slot was taken by someone else. We have flagged your payment for a refund — please call us.',
  ServerError: 'We could not confirm the payment with bKash. If money was deducted, please call us with your TrxID.',
  BookingNotFound: 'We could not find this booking.',
  MissingBookingId: 'The payment link was incomplete.',
}

function FailedContent() {
  const params = useSearchParams()
  const reason = params.get('reason') || ''
  const message = REASONS[reason] || 'The payment could not be completed. Nothing was charged and your slot has been released.'

  return (
    <div className="container-page py-16 sm:py-24">
      <div className="card mx-auto max-w-md animate-fade-up p-8 text-center sm:p-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
          <AlertTriangle className="h-8 w-8" />
        </span>
        <p className="mt-4 text-sm font-semibold uppercase tracking-wider text-slate-500">Payment incomplete</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Booking not completed</h1>
        <p className="mt-3 text-slate-600">{message}</p>
        <div className="mt-8 grid gap-2">
          <Link href="/fields" className="btn-primary btn-lg">
            <RefreshCw className="h-4 w-4" /> Try again
          </Link>
          <a href={SITE.phoneHref} className="btn-secondary">
            <Phone className="h-4 w-4" /> Call {SITE.phone}
          </a>
        </div>
      </div>
    </div>
  )
}

export default function BookingFailedPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-pitch-600" /></div>}>
          <FailedContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  )
}
