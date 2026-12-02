'use client'

import { useEffect, useMemo, useState, type ElementType } from 'react'
import { format } from 'date-fns'
import { Slot, Field } from '@/types/turf'
import CalendarPicker from '@/components/CalendarPicker'
import { MAX_DAYS_AHEAD, getSlotDuration, getTierBadgeInfo } from '@/utils/slotGenerator'
import { addDaysToDateStr, dayOfWeek, formatSlotTime, timeToMinutes, venueNow } from '@/utils/time'
import { Check, CalendarDays, RefreshCw, Sun, Sunrise, Sunset, Moon, AlertCircle, Clock } from 'lucide-react'

interface SlotPickerProps {
  field: Field
  selectedSlots: Slot[]
  onToggleSlot: (slot: Slot) => void
  maxDaysAhead?: number
  /** Admin counter bookings may record a session that already started */
  allowPast?: boolean
  /** Change this number to force a reload (e.g. after a booking conflict) */
  refreshKey?: number
  onDateChange?: (date: string) => void
  /** Controlled date (e.g. several pickers sharing one date in a combo booking) */
  date?: string
  hideDatePicker?: boolean
}

type TimeFilter = 'all' | 'morning' | 'afternoon' | 'evening' | 'night'

const FILTERS: { key: TimeFilter; label: string; icon: ElementType; from: number; to: number }[] = [
  { key: 'all', label: 'All day', icon: Clock, from: 0, to: 1440 },
  { key: 'morning', label: 'Morning', icon: Sunrise, from: 0, to: 720 },
  { key: 'afternoon', label: 'Afternoon', icon: Sun, from: 720, to: 1020 },
  { key: 'evening', label: 'Evening', icon: Sunset, from: 1020, to: 1260 },
  { key: 'night', label: 'Night', icon: Moon, from: 1260, to: 1440 },
]

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function dateFromStr(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export default function SlotPicker({
  field,
  selectedSlots,
  onToggleSlot,
  maxDaysAhead = MAX_DAYS_AHEAD,
  allowPast = false,
  refreshKey = 0,
  onDateChange,
  date,
  hideDatePicker = false,
}: SlotPickerProps) {
  const today = venueNow().date
  const [internalDate, setInternalDate] = useState<string>(date || selectedSlots[0]?.slot_date || today)
  const selectedDate = date ?? internalDate
  const [showCalendar, setShowCalendar] = useState(false)
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all')
  const [reloadTick, setReloadTick] = useState(0)
  const [result, setResult] = useState<{ key: string; slots: Slot[]; error: string } | null>(null)

  // Loading is derived: the current request key has no result yet
  const requestKey = `${field.id}|${selectedDate}|${refreshKey}|${reloadTick}`
  const loading = result?.key !== requestKey
  const slots = loading ? [] : result.slots
  const error = loading ? '' : result.error

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/slots?field_id=${encodeURIComponent(field.id)}&date=${selectedDate}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data?.error || 'Could not load slots')
        setResult({ key: requestKey, slots: Array.isArray(data) ? data : [], error: '' })
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setResult({ key: requestKey, slots: [], error: err.message || 'Could not load slots' })
      })
    return () => controller.abort()
  }, [requestKey, field.id, selectedDate])

  const changeDate = (newDate: string) => {
    setInternalDate(newDate)
    setShowCalendar(false)
    onDateChange?.(newDate)
  }

  const dateStrip = useMemo(
    () => Array.from({ length: Math.min(14, maxDaysAhead + 1) }, (_, i) => addDaysToDateStr(today, i)),
    [today, maxDaysAhead]
  )

  const filter = FILTERS.find((f) => f.key === timeFilter)!
  const visibleSlots = slots.filter((s) => {
    const m = timeToMinutes(s.start_time)
    return m >= filter.from && m < filter.to
  })
  const availableCount = slots.filter((s) => s.status === 'available' && (allowPast || !s.is_past)).length
  const duration = getSlotDuration(field)
  const durationLabel = duration >= 60 ? `${duration / 60} hr${duration > 60 ? 's' : ''}` : `${duration} min`

  const isSelected = (slot: Slot) =>
    selectedSlots.some((s) => s.slot_date === slot.slot_date && s.start_time === slot.start_time && s.field_id === slot.field_id)

  return (
    <div className="space-y-5">
      {/* Date strip */}
      <div className={hideDatePicker ? 'hidden' : ''}>
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-800">Pick a date</span>
          <button type="button" onClick={() => setShowCalendar((v) => !v)} className="btn-ghost btn-sm text-pitch-700">
            <CalendarDays className="h-4 w-4" />
            {showCalendar ? 'Hide calendar' : 'More dates'}
          </button>
        </div>

        {showCalendar ? (
          <CalendarPicker
            selectedDate={dateFromStr(selectedDate)}
            onSelectDate={(d) => changeDate(format(d, 'yyyy-MM-dd'))}
            maxDaysAhead={maxDaysAhead}
            allowPast={allowPast}
          />
        ) : (
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {!dateStrip.includes(selectedDate) && (
              <DateChip dateStr={selectedDate} active today={today} onClick={() => setShowCalendar(true)} />
            )}
            {dateStrip.map((d) => (
              <DateChip key={d} dateStr={d} active={d === selectedDate} today={today} onClick={() => changeDate(d)} />
            ))}
          </div>
        )}
      </div>

      {/* Time-of-day filter */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-2xl bg-slate-100 p-1">
        {FILTERS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTimeFilter(key)}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition ${
              timeFilter === key ? 'bg-white text-pitch-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Header + legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-800">
            {format(dateFromStr(selectedDate), 'EEEE, d MMMM')}
            {selectedDate === today && <span className="ml-2 badge-green">Today</span>}
          </p>
          <p className="text-xs text-slate-500">
            {loading ? 'Checking availability…' : `${availableCount} slot${availableCount === 1 ? '' : 's'} available · ${durationLabel} each`}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-white ring-1 ring-slate-300" />Open</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-pitch-600" />Selected</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" />Taken</span>
        </div>
      </div>

      {/* Slot grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton h-[74px] rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
          <AlertCircle className="h-6 w-6" />
          <p>{error}</p>
          <button type="button" onClick={() => setReloadTick((t) => t + 1)} className="btn-secondary btn-sm">
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      ) : visibleSlots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          {slots.length === 0 ? 'This arena has no sessions on this date.' : 'No sessions in this part of the day.'}
          {slots.length > 0 && (
            <button type="button" onClick={() => setTimeFilter('all')} className="mt-2 block w-full font-semibold text-pitch-700">
              Show all hours
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {visibleSlots.map((slot, i) => {
            const selected = isSelected(slot)
            const past = !!slot.is_past && !allowPast
            const taken = slot.status !== 'available'
            const disabled = (taken || past) && !selected
            const tier = getTierBadgeInfo(slot.tier)

            return (
              <button
                key={`${slot.slot_date}-${slot.start_time}`}
                type="button"
                disabled={disabled}
                onClick={() => onToggleSlot(slot)}
                style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
                aria-pressed={selected}
                className={`group relative flex animate-fade-up flex-col rounded-xl border p-3 text-left transition-all duration-200 ${
                  selected
                    ? 'border-pitch-600 bg-pitch-600 text-white shadow-lg shadow-pitch-600/25'
                    : disabled
                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                      : 'border-slate-200 bg-white text-slate-800 hover:-translate-y-0.5 hover:border-pitch-400 hover:shadow-md'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className={`text-sm font-semibold ${disabled ? 'line-through decoration-slate-300' : ''}`}>
                    {formatSlotTime(slot.start_time)}
                  </span>
                  {selected ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-pitch-700">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  ) : disabled ? (
                    <span className="text-[10px] font-semibold uppercase tracking-wide">
                      {past ? 'Passed' : slot.status === 'booked' ? 'Booked' : 'Closed'}
                    </span>
                  ) : (
                    <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}>
                      {tier.icon} {tier.label}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex items-end justify-between">
                  <span className={`text-[11px] ${selected ? 'text-pitch-100' : 'text-slate-500'}`}>
                    to {formatSlotTime(slot.end_time)}
                  </span>
                  {!disabled && (
                    <span className={`text-sm font-bold ${selected ? 'text-white' : 'text-pitch-700'}`}>
                      ৳{Number(slot.price).toLocaleString()}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function DateChip({
  dateStr,
  active,
  today,
  onClick,
}: {
  dateStr: string
  active: boolean
  today: string
  onClick: () => void
}) {
  const [, m, d] = dateStr.split('-').map(Number)
  const dow = dayOfWeek(dateStr)
  const isWeekend = dow === 5 || dow === 6
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-w-[64px] flex-col items-center rounded-2xl border px-3 py-2 transition-all ${
        active
          ? 'border-pitch-600 bg-pitch-600 text-white shadow-md shadow-pitch-600/25'
          : 'border-slate-200 bg-white text-slate-700 hover:border-pitch-300 hover:bg-pitch-50'
      }`}
    >
      <span className={`text-[11px] font-semibold uppercase ${active ? 'text-pitch-100' : isWeekend ? 'text-amber-600' : 'text-slate-400'}`}>
        {dateStr === today ? 'Today' : WEEKDAY_SHORT[dow]}
      </span>
      <span className="font-display text-lg font-bold leading-tight">{d}</span>
      <span className={`text-[10px] ${active ? 'text-pitch-100' : 'text-slate-400'}`}>{MONTH_SHORT[m - 1]}</span>
    </button>
  )
}
