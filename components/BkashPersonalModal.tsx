'use client'

import { useEffect, useState } from 'react'
import { X, Copy, Check, Smartphone, AlertCircle, Loader2, ArrowRight } from 'lucide-react'
import { isValidBdPhone } from '@/utils/time'

interface BkashPersonalModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (senderNumber: string, transactionId: string) => void
  advanceAmount: number
  remainingAmount?: number
  personalNumber: string
  accountName?: string
  qrUrl?: string
  isLoading: boolean
}

export default function BkashPersonalModal({
  isOpen,
  onClose,
  onConfirm,
  advanceAmount,
  remainingAmount = 0,
  personalNumber,
  accountName,
  qrUrl,
  isLoading,
}: BkashPersonalModalProps) {
  const [senderNumber, setSenderNumber] = useState('')
  const [trxId, setTrxId] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !isLoading && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, isLoading, onClose])

  if (!isOpen) return null

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(personalNumber.replace(/\D/g, ''))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard unavailable */
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const cleanTrx = trxId.trim().toUpperCase()
    if (!isValidBdPhone(senderNumber)) {
      setError('Enter the 11-digit bKash number you sent the money from.')
      return
    }
    if (!/^[A-Z0-9]{8,12}$/.test(cleanTrx)) {
      setError('Enter the TrxID from your bKash confirmation SMS (e.g. 9J47XQ2P1Z).')
      return
    }
    onConfirm(senderNumber.trim(), cleanTrx)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="bkash-modal-title">
      <div className="w-full max-w-md animate-scale-in overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between bg-[#e2136e] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Smartphone className="h-5 w-5" />
            </span>
            <div>
              <h3 id="bkash-modal-title" className="font-semibold">bKash Send Money</h3>
              <p className="text-xs text-white/80">বিকাশে অগ্রিম পাঠিয়ে TrxID দিন</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={isLoading} className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <ol className="space-y-3 text-sm text-slate-600">
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-50 text-xs font-bold text-[#e2136e]">1</span>
              <div className="flex-1">
                Send <strong className="text-slate-900">৳{advanceAmount.toLocaleString()}</strong> with bKash <em>Send Money</em> to:
                <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <div>
                    <p className="font-mono text-base font-bold tracking-wider text-slate-900">{personalNumber}</p>
                    {accountName && <p className="text-xs text-slate-500">{accountName}</p>}
                  </div>
                  <button type="button" onClick={handleCopy} className="btn-secondary btn-sm">
                    {copied ? <Check className="h-3.5 w-3.5 text-pitch-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                {qrUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrUrl} alt="bKash QR code" className="mt-3 h-36 w-36 rounded-xl border border-slate-200" />
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-50 text-xs font-bold text-[#e2136e]">2</span>
              <span>Enter your bKash number and the TrxID from the confirmation SMS below.</span>
            </li>
          </ol>

          {remainingAmount > 0 && (
            <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              Remaining <strong className="text-slate-900">৳{remainingAmount.toLocaleString()}</strong> is paid at the counter on match day.
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="bk-sender">Your bKash number</label>
              <input id="bk-sender" type="tel" inputMode="numeric" autoComplete="tel" placeholder="01XXXXXXXXX" value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} className="input font-mono" />
            </div>
            <div>
              <label className="label" htmlFor="bk-trx">Transaction ID (TrxID)</label>
              <input id="bk-trx" type="text" autoCapitalize="characters" placeholder="e.g. 9J47XQ2P1Z" value={trxId} onChange={(e) => setTrxId(e.target.value.toUpperCase())} className="input font-mono uppercase" />
            </div>

            {error && (
              <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}

            <button type="submit" disabled={isLoading} className="btn w-full bg-[#e2136e] py-3 text-white hover:bg-[#c50f5f]">
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isLoading ? 'Submitting…' : 'Submit for verification'}
              {!isLoading && <ArrowRight className="h-4 w-4" />}
            </button>
            <p className="text-center text-xs text-slate-500">Your slot is reserved now and confirmed once we verify the payment.</p>
          </form>
        </div>
      </div>
    </div>
  )
}
