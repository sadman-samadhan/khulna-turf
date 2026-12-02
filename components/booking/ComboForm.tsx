'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowLeft, Sparkles } from 'lucide-react'
import SlotPicker from '@/components/SlotPicker'
import CheckoutPanel from '@/components/booking/CheckoutPanel'
import { ComboOffer, Field, Slot } from '@/types/turf'
import { PublicTurfSettings } from '@/types/settings'
import { formatSlotTime, timeToMinutes, venueNow } from '@/utils/time'
import { sportMeta } from '@/utils/site'

export default function ComboForm({
  combo,
  fields,
  settings,
}: {
  combo: ComboOffer
  fields: Field[] // one per combo activity, same order as combo.slots
  settings: PublicTurfSettings
}) {
  const [date, setDate] = useState(venueNow().date)
  const [picks, setPicks] = useState<(Slot | null)[]>(combo.slots.map(() => null))
  const [refreshKey, setRefreshKey] = useState(0)

  const changeDate = (d: string) => {
    setDate(d)
    setPicks(combo.slots.map(() => null))
  }

  const pick = (index: number, slot: Slot) => {
    setPicks((prev) => prev.map((p, i) => (i === index ? (p?.start_time === slot.start_time ? null : slot) : p)))
  }

  const handleConflict = useCallback(() => {
    setPicks(combo.slots.map(() => null))
    setRefreshKey((k) => k + 1)
  }, [combo.slots])

  const chosen = picks.filter(Boolean) as Slot[]
  const overlap = chosen.some((a, i) =>
    chosen.some(
      (b, j) =>
        i < j &&
        timeToMinutes(a.start_time) < timeToMinutes(b.end_time, true) &&
        timeToMinutes(b.start_time) < timeToMinutes(a.end_time, true)
    )
  )

  const blockedReason =
    chosen.length < combo.slots.length
      ? 'Please choose a time for every activity.'
      : overlap
        ? 'The activities overlap — choose times that follow each other.'
        : null

  const savings = Number(combo.original_price) - Number(combo.combo_price)

  return (
    <div className="container-page py-6 sm:py-10">
      <Link href="/" className="btn-ghost btn-sm -ml-3 mb-4">
        <ArrowLeft className="h-4 w-4" /> Home
      </Link>

      <div className="card mb-6 overflow-hidden">
        <div className="flex flex-col gap-4 bg-gradient-to-r from-pitch-700 to-pitch-600 p-6 text-white sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" /> Combo deal
            </span>
            <h1 className="mt-2 text-3xl font-bold">{combo.name}</h1>
            {combo.description && <p className="mt-1 max-w-2xl text-sm text-pitch-50/90">{combo.description}</p>}
          </div>
          <div className="text-left sm:text-right">
            <p className="text-sm text-pitch-100 line-through">৳{Number(combo.original_price).toLocaleString()}</p>
            <p className="font-display text-4xl font-bold">৳{Number(combo.combo_price).toLocaleString()}</p>
            {savings > 0 && <span className="badge mt-1 bg-lime-300 text-pitch-950">You save ৳{savings.toLocaleString()}</span>}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-5 lg:col-span-7">
          {combo.slots.map((activity, i) => {
            const field = fields[i]
            const sport = sportMeta(field.sport_type)
            return (
              <div key={i} className="card p-5 sm:p-6">
                <div className="mb-5 flex items-start justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-pitch-600 text-sm text-white">{i + 1}</span>
                    {sport.emoji} {activity.label || field.name}
                  </h2>
                  {picks[i] && (
                    <span className="badge-green whitespace-nowrap">
                      {formatSlotTime(picks[i]!.start_time)} – {formatSlotTime(picks[i]!.end_time)}
                    </span>
                  )}
                </div>
                <SlotPicker
                  field={field}
                  selectedSlots={picks[i] ? [picks[i]!] : []}
                  onToggleSlot={(slot) => pick(i, slot)}
                  refreshKey={refreshKey}
                  date={date}
                  onDateChange={changeDate}
                  hideDatePicker={i > 0}
                />
                {i > 0 && <p className="mt-3 text-xs text-slate-500">All activities in a combo are on the same date as activity 1.</p>}
              </div>
            )
          })}

          {overlap && (
            <p className="flex animate-fade-in items-center gap-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" /> The selected times overlap. Pick a time for activity 2 after activity 1 ends.
            </p>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <CheckoutPanel
              settings={settings}
              lines={[
                {
                  label: combo.name,
                  sub: chosen.map((s) => formatSlotTime(s.start_time)).join(' + ') || 'Choose your times',
                  amount: Number(combo.combo_price),
                },
              ]}
              grossTotal={Number(combo.combo_price)}
              advanceFee={Number(combo.advance_fee ?? 500)}
              blockedReason={blockedReason}
              buildPayload={() => ({
                combo_offer_id: combo.id,
                field_id: fields[0].id,
                slots: picks.map((p) => ({ field_id: p?.field_id, slot_date: date, start_time: p?.start_time })),
              })}
              onConflict={handleConflict}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
