'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowLeft, Info, X } from 'lucide-react'
import SlotPicker from '@/components/SlotPicker'
import CheckoutPanel from '@/components/booking/CheckoutPanel'
import { Field, Slot } from '@/types/turf'
import { PublicTurfSettings } from '@/types/settings'
import { formatSlotTime, timeToMinutes } from '@/utils/time'
import { sportMeta } from '@/utils/site'

export default function BookingForm({ field, settings }: { field: Field; settings: PublicTurfSettings }) {
  const [selected, setSelected] = useState<Slot[]>([])
  const [refreshKey, setRefreshKey] = useState(0)
  const sport = sportMeta(field.sport_type)

  const toggleSlot = (slot: Slot) => {
    setSelected((prev) => {
      // One booking covers one date: picking a slot on another date starts a new selection
      if (prev.length && prev[0].slot_date !== slot.slot_date) return [slot]
      const exists = prev.some((s) => s.start_time === slot.start_time)
      const next = exists ? prev.filter((s) => s.start_time !== slot.start_time) : [...prev, slot]
      return next.sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
    })
  }

  const handleConflict = useCallback(() => {
    setSelected([])
    setRefreshKey((k) => k + 1)
  }, [])

  const grossTotal = selected.reduce((sum, s) => sum + Number(s.price), 0)
  const dateLabel = selected[0]
    ? new Date(`${selected[0].slot_date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    : ''

  return (
    <div className="container-page py-6 sm:py-10">
      <Link href={`/fields/${field.id}`} className="btn-ghost btn-sm -ml-3 mb-4">
        <ArrowLeft className="h-4 w-4" /> {field.name}
      </Link>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className={`badge ring-1 ${sport.soft} ${sport.accent}`}>
            {sport.emoji} {sport.label}
          </span>
          <h1 className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">Book {field.name}</h1>
        </div>
      </div>

      <div className="grid gap-6 pb-24 lg:grid-cols-12 lg:gap-8 lg:pb-0">
        <div className="space-y-5 lg:col-span-7">
          <div className="card p-5 sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 text-lg font-semibold text-slate-900">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-pitch-600 text-sm text-white">1</span>
              Choose date & time
            </h2>
            <SlotPicker
              field={field}
              selectedSlots={selected}
              onToggleSlot={toggleSlot}
              refreshKey={refreshKey}
            />
          </div>

          {selected.length > 0 && (
            <div className="card animate-fade-in p-4">
              <p className="mb-2 text-sm font-semibold text-slate-800">
                Your selection · {dateLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {selected.map((s) => (
                  <span key={s.start_time} className="chip border-pitch-200 bg-pitch-50 text-pitch-800">
                    {formatSlotTime(s.start_time)} – {formatSlotTime(s.end_time)}
                    <button type="button" onClick={() => toggleSlot(s)} aria-label="Remove slot" className="rounded-full p-0.5 hover:bg-pitch-100">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {(field.rules || settings.field_rules) && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="flex items-center gap-2 font-semibold"><Info className="h-4 w-4" /> Before you book</p>
              <p className="mt-1 leading-relaxed">{field.rules || settings.field_rules}</p>
            </div>
          )}
        </div>

        <div id="checkout" className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <CheckoutPanel
              settings={settings}
              lines={selected.map((s) => ({
                label: `${formatSlotTime(s.start_time)} – ${formatSlotTime(s.end_time)}`,
                sub: s.tier === 'super_peak' ? 'Super peak' : s.tier === 'off_peak' ? 'Off peak' : 'On peak',
                amount: Number(s.price),
              }))}
              grossTotal={grossTotal}
              advanceFee={Number(field.advance_fee ?? 500)}
              couponFieldId={field.id}
              blockedReason={selected.length === 0 ? 'Please choose at least one time slot.' : null}
              buildPayload={() => ({
                field_id: field.id,
                slots: selected.map((s) => ({ slot_date: s.slot_date, start_time: s.start_time })),
              })}
              onConflict={handleConflict}
            />
          </div>
        </div>
      </div>

      {/* Mobile summary bar */}
      {selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 animate-fade-up border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.15)] backdrop-blur lg:hidden">
          <div className="container-page flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">{selected.length} slot{selected.length > 1 ? 's' : ''} · {dateLabel}</p>
              <p className="font-display text-lg font-bold text-slate-900">৳{grossTotal.toLocaleString()}</p>
            </div>
            <a href="#checkout" className="btn-primary">
              Continue <ArrowDown className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
