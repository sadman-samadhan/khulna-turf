import { Field, Slot, SlotTier, Booking } from '@/types/turf'
import { timeToMinutes, minutesToTime, dayOfWeek, venueNow, formatSlotTime } from '@/utils/time'

export { formatSlotTime }

export interface GenerateSlotsOptions {
  field: Field
  date: string // 'YYYY-MM-DD'
  existingSlots?: Slot[] // DB rows for this field + date (overrides, blocks, claimed slots)
  bookings?: Booking[] // active bookings that may overlap this field + date
  now?: Date
}

/**
 * Fixed venue schedule: every arena runs non-stop, 24 hours a day, in 1.5-hour sessions
 * starting at 12:00 AM (12:00, 1:30, 3:00 … 10:30 PM → 16 slots per day).
 */
export const SLOT_DURATION_MINUTES = 90
export const DAY_OPENING_MINUTES = 0
export const DAY_CLOSING_MINUTES = 1440

/** Customers can book today plus the next 89 days (90 days in total). */
export const BOOKING_WINDOW_DAYS = 90
/** Offset of the last bookable date from today (today + 89). */
export const MAX_DAYS_AHEAD = BOOKING_WINDOW_DAYS - 1

/** Start times ('HH:MM:SS') of every slot in a day. */
export const SLOT_START_TIMES: string[] = Array.from(
  { length: Math.floor((DAY_CLOSING_MINUTES - DAY_OPENING_MINUTES) / SLOT_DURATION_MINUTES) },
  (_, i) => minutesToTime(DAY_OPENING_MINUTES + i * SLOT_DURATION_MINUTES)
)

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function getSlotDuration(_field?: unknown): number {
  return SLOT_DURATION_MINUTES
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function getOperatingWindow(_field?: unknown) {
  return { opening: DAY_OPENING_MINUTES, closing: DAY_CLOSING_MINUTES }
}

/**
 * Off peak / on peak / super peak price for a slot.
 * - Super peak: configured weekend days, inside the super-peak window
 * - Off peak: other days, inside the off-peak window
 * - On peak: everything else
 */
export function determineSlotTier(
  dateStr: string,
  startMinutes: number,
  field: Field
): { tier: SlotTier; price: number } {
  const tierSettings = field.tier_settings
  const weekendDays = tierSettings?.super_peak?.weekend_days?.length ? tierSettings.super_peak.weekend_days : [5, 6]
  const isWeekend = weekendDays.includes(dayOfWeek(dateStr))

  const superStart = timeToMinutes(tierSettings?.super_peak?.start_time || '16:00', false)
  const superEnd = timeToMinutes(tierSettings?.super_peak?.end_time || '24:00', true)
  const offStart = timeToMinutes(tierSettings?.off_peak?.start_time || '06:00', false)
  const offEnd = timeToMinutes(tierSettings?.off_peak?.end_time || '16:00', true)

  const baseRate = Number(field.hourly_rate) || 1600
  const offPeakPrice = Number(field.off_peak_price) || Math.round(baseRate * 0.75)
  const onPeakPrice = Number(field.on_peak_price) || baseRate
  const superPeakPrice = Number(field.super_peak_price) || Math.round(baseRate * 1.25)

  if (isWeekend && startMinutes >= superStart && startMinutes < superEnd) {
    return { tier: 'super_peak', price: superPeakPrice }
  }
  if (!isWeekend && startMinutes >= offStart && startMinutes < offEnd) {
    return { tier: 'off_peak', price: offPeakPrice }
  }
  return { tier: 'on_peak', price: onPeakPrice }
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd
}

/**
 * Builds the full schedule for a field on a date. Slots are computed on the fly from the
 * field's operating hours, so every date always has slots — no manual generation needed.
 * DB rows (if any) are layered on top: blocked/booked rows and admin price overrides.
 */
export function generateSlotsForDate({
  field,
  date,
  existingSlots = [],
  bookings = [],
  now,
}: GenerateSlotsOptions): Slot[] {
  const duration = getSlotDuration(field)
  const { opening, closing } = getOperatingWindow(field)
  const venue = venueNow(now)
  const fieldUnavailable = field.status && field.status !== 'active'

  const dbRows = existingSlots
    .filter((s) => s.slot_date === date)
    .map((s) => ({ row: s, start: timeToMinutes(s.start_time), end: timeToMinutes(s.end_time, true) }))

  // Bookings that are not tied to slot rows (older data) are matched by time overlap
  const looseBookings = bookings
    .filter(
      (b) =>
        b.status !== 'cancelled' &&
        b.booking_date === date &&
        b.field_id === field.id &&
        !b.slot_id &&
        !(b.slot_ids && b.slot_ids.length > 0)
    )
    .map((b) => ({ start: timeToMinutes(b.start_time), end: timeToMinutes(b.end_time, true) }))

  const slots: Slot[] = []

  for (let start = opening; start + duration <= closing; start += duration) {
    const end = start + duration
    const startTime = minutesToTime(start)
    const endTime = minutesToTime(end)
    const { tier, price } = determineSlotTier(date, start, field)

    const exact = dbRows.find((r) => r.start === start)?.row
    const overlapping = dbRows.filter((r) => overlaps(start, end, r.start, r.end)).map((r) => r.row)

    let status: Slot['status'] = 'available'
    if (overlapping.some((r) => r.status === 'booked')) status = 'booked'
    else if (looseBookings.some((b) => overlaps(start, end, b.start, b.end))) status = 'booked'
    else if (overlapping.some((r) => r.status === 'maintenance')) status = 'maintenance'
    else if (overlapping.some((r) => r.status === 'blocked')) status = 'blocked'
    if (fieldUnavailable && status === 'available') status = 'maintenance'

    const isPast = date < venue.date || (date === venue.date && start <= venue.minutes)

    // Admin price overrides win; booked/blocked rows keep the price they were saved with
    const useRowPrice = exact && (exact.price_override || exact.status !== 'available')
    const finalPrice = useRowPrice && exact.price !== undefined && exact.price !== null ? Number(exact.price) : price

    slots.push({
      id: exact?.id || `auto-${field.id}-${date}-${startTime.slice(0, 5).replace(':', '')}`,
      field_id: field.id,
      slot_date: date,
      start_time: startTime,
      end_time: endTime,
      price: finalPrice,
      tier: exact?.price_override && exact.tier ? exact.tier : tier,
      duration_minutes: duration,
      status,
      price_override: !!exact?.price_override,
      is_past: isPast,
    })
  }

  return slots
}

export function isVirtualSlotId(id: string | null | undefined): boolean {
  return !id || id.startsWith('auto-') || id.startsWith('virtual-')
}

export function getTierBadgeInfo(tier?: SlotTier) {
  switch (tier) {
    case 'super_peak':
      return {
        label: 'Super Peak',
        icon: '🔥',
        badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
        color: 'text-violet-600',
      }
    case 'off_peak':
      return {
        label: 'Off Peak',
        icon: '☀️',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        color: 'text-amber-600',
      }
    case 'on_peak':
    default:
      return {
        label: 'On Peak',
        icon: '⚡',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        color: 'text-emerald-600',
      }
  }
}
