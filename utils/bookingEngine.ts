import type { SupabaseClient } from '@supabase/supabase-js'
import { Booking, Coupon, Field, Slot } from '@/types/turf'
import { BOOKING_WINDOW_DAYS, MAX_DAYS_AHEAD, SLOT_START_TIMES, generateSlotsForDate } from '@/utils/slotGenerator'
import { addDaysToDateStr, normalizePhone, timeToMinutes, venueNow } from '@/utils/time'

/** How long an unpaid bKash gateway booking holds its slots before they are released. */
export const PAYMENT_HOLD_MINUTES = 15

export interface ClaimedSlot {
  id: string
  field_id: string
  slot_date: string
  start_time: string
  end_time: string
  price: number
  tier?: string
}

type ClaimResult = { ok: true; slots: ClaimedSlot[] } | { ok: false; error: string; status: number }

/** Live schedule for one field and date, merging DB rows and active bookings. */
export async function loadSchedule(supabase: SupabaseClient, field: Field, date: string): Promise<Slot[]> {
  const [{ data: dbSlots }, { data: bookings }] = await Promise.all([
    supabase.from('slots').select('*').eq('field_id', field.id).eq('slot_date', date),
    supabase
      .from('bookings')
      .select('id, field_id, slot_id, slot_ids, booking_date, start_time, end_time, status')
      .eq('field_id', field.id)
      .eq('booking_date', date)
      .neq('status', 'cancelled'),
  ])
  return generateSlotsForDate({
    field,
    date,
    existingSlots: (dbSlots || []) as Slot[],
    bookings: (bookings || []) as Booking[],
  })
}

/** Sets claimed slot rows back to 'available'. */
export async function releaseSlots(supabase: SupabaseClient, slotIds: (string | null | undefined)[]) {
  const ids = Array.from(new Set(slotIds.filter((id): id is string => !!id && !id.startsWith('auto-'))))
  if (ids.length === 0) return
  await supabase.from('slots').update({ status: 'available' }).in('id', ids).eq('status', 'booked')
}

type HeldBooking = Pick<Booking, 'slot_id' | 'slot_ids'> &
  Partial<Pick<Booking, 'field_id' | 'booking_date' | 'start_time' | 'end_time'>>

/**
 * Releases every slot held by a booking. New bookings reference their slot rows by id;
 * bookings created by older versions only have a time range, so fall back to that.
 */
export async function releaseBookingSlots(supabase: SupabaseClient, booking: HeldBooking) {
  const ids = [booking.slot_id, ...(booking.slot_ids || [])].filter((id): id is string => !!id && !id.startsWith('auto-'))
  if (ids.length > 0) return releaseSlots(supabase, ids)

  if (booking.field_id && booking.booking_date && booking.start_time && booking.end_time) {
    await supabase
      .from('slots')
      .update({ status: 'available' })
      .eq('field_id', booking.field_id)
      .eq('slot_date', booking.booking_date)
      .gte('start_time', booking.start_time)
      .lt('start_time', booking.end_time)
      .eq('status', 'booked')
  }
}

/** Gives back a coupon use when the booking that consumed it never went through. */
export async function returnCouponUse(supabase: SupabaseClient, couponId: string | null | undefined) {
  if (!couponId) return
  const { data } = await supabase.from('coupons').select('used_count').eq('id', couponId).maybeSingle()
  if (data && (data.used_count || 0) > 0) {
    await supabase.from('coupons').update({ used_count: data.used_count - 1 }).eq('id', couponId)
  }
}

let lastExpiryRun = 0

/**
 * Cancels bKash gateway bookings whose payment was never completed and frees their slots,
 * so abandoned checkouts don't lock slots forever. Throttled to once a minute per instance.
 */
export async function expireStaleHolds(supabase: SupabaseClient, force = false) {
  const nowMs = Date.now()
  if (!force && nowMs - lastExpiryRun < 60_000) return 0
  lastExpiryRun = nowMs

  const cutoff = new Date(nowMs - PAYMENT_HOLD_MINUTES * 60_000).toISOString()
  const { data: stale } = await supabase
    .from('bookings')
    .select('id, slot_id, slot_ids, coupon_id')
    .eq('payment_method', 'BKASH')
    .eq('status', 'pending')
    .eq('advance_paid', false)
    .lt('created_at', cutoff)
    .limit(200)

  if (!stale || stale.length === 0) return 0

  await supabase
    .from('bookings')
    .update({
      status: 'cancelled',
      payment_status: 'Failed',
      admin_notes: 'Auto-cancelled: bKash payment was not completed in time.',
      updated_at: new Date().toISOString(),
    })
    .in('id', stale.map((b) => b.id))

  for (const b of stale) {
    await releaseBookingSlots(supabase, b)
    await returnCouponUse(supabase, b.coupon_id)
  }
  return stale.length
}

/**
 * Atomically reserves slots. Each requested start time is validated against the live
 * schedule (so prices come from the server, not the browser), then claimed with a
 * conditional update that only succeeds while the row is still 'available'. If any slot
 * fails, the slots claimed so far are released.
 */
export async function claimSlots(
  supabase: SupabaseClient,
  requests: { field: Field; date: string; start_time: string }[],
  { allowPast = false } = {}
): Promise<ClaimResult> {
  if (requests.length === 0) return { ok: false, error: 'Please select at least one time slot.', status: 400 }

  const scheduleCache = new Map<string, Slot[]>()
  const claimed: ClaimedSlot[] = []

  const fail = async (error: string, status = 409): Promise<ClaimResult> => {
    await releaseSlots(supabase, claimed.map((c) => c.id))
    return { ok: false, error, status }
  }

  for (const req of requests) {
    if (req.field.status !== 'active') {
      return fail(`${req.field.name} is not accepting bookings right now.`, 400)
    }

    const key = `${req.field.id}|${req.date}`
    if (!scheduleCache.has(key)) scheduleCache.set(key, await loadSchedule(supabase, req.field, req.date))
    const schedule = scheduleCache.get(key)!

    const wanted = timeToMinutes(req.start_time)
    const slot = schedule.find((s) => timeToMinutes(s.start_time) === wanted)
    if (!slot) return fail('One of the selected time slots does not exist for this arena.', 400)
    if (slot.is_past && !allowPast) return fail('One of the selected time slots has already started.', 400)
    if (slot.status !== 'available') return fail('Sorry — one of the selected slots was just booked. Please pick another time.')

    // Make sure a row exists, without touching rows that already exist (blocked, overridden…)
    const { error: insertError } = await supabase.from('slots').upsert(
      {
        field_id: req.field.id,
        slot_date: req.date,
        start_time: slot.start_time,
        end_time: slot.end_time,
        price: slot.price,
        tier: slot.tier,
        status: 'available',
      },
      { onConflict: 'field_id,slot_date,start_time', ignoreDuplicates: true }
    )
    if (insertError) return fail(`Could not reserve slot: ${insertError.message}`, 500)

    const { data: rows, error: claimError } = await supabase
      .from('slots')
      .update({ status: 'booked' })
      .eq('field_id', req.field.id)
      .eq('slot_date', req.date)
      .eq('start_time', slot.start_time)
      .eq('status', 'available')
      .select('id')

    if (claimError) return fail(`Could not reserve slot: ${claimError.message}`, 500)
    if (!rows || rows.length === 0) {
      return fail('Sorry — one of the selected slots was just booked. Please pick another time.')
    }

    claimed.push({
      id: rows[0].id,
      field_id: req.field.id,
      slot_date: req.date,
      start_time: slot.start_time,
      end_time: slot.end_time,
      price: Number(slot.price),
      tier: slot.tier,
    })
  }

  return { ok: true, slots: claimed }
}

/** Re-claims slots for a booking that an admin restores from 'cancelled'. */
export async function reclaimSlotIds(supabase: SupabaseClient, slotIds: string[]): Promise<boolean> {
  const ids = slotIds.filter((id) => id && !id.startsWith('auto-'))
  if (ids.length === 0) return true
  const { data } = await supabase
    .from('slots')
    .update({ status: 'booked' })
    .in('id', ids)
    .eq('status', 'available')
    .select('id')
  if ((data?.length || 0) === ids.length) return true
  await releaseSlots(supabase, (data || []).map((r) => r.id))
  return false
}

export type CouponResult =
  | { valid: true; discount: number; coupon: Coupon }
  | { valid: false; message: string }

/** Validates a coupon code against an order amount. Used by both the preview and the booking itself. */
export async function evaluateCoupon(
  supabase: SupabaseClient,
  code: string,
  amount: number,
  field?: Pick<Field, 'id' | 'sport_type'> | null
): Promise<CouponResult> {
  const cleanCode = code.trim().toUpperCase()
  if (!cleanCode) return { valid: false, message: 'Please enter a coupon code.' }

  const { data } = await supabase.from('coupons').select('*').eq('code', cleanCode).eq('is_active', true).maybeSingle()
  const coupon = data as Coupon | null
  if (!coupon) return { valid: false, message: 'Invalid or expired coupon code.' }

  const now = new Date()
  if (coupon.valid_from && new Date(coupon.valid_from) > now) return { valid: false, message: 'This coupon is not active yet.' }
  if (coupon.valid_until && new Date(coupon.valid_until) < now) return { valid: false, message: 'This coupon has expired.' }
  if (coupon.usage_limit && coupon.usage_limit > 0 && (coupon.used_count || 0) >= coupon.usage_limit) {
    return { valid: false, message: 'This coupon has reached its usage limit.' }
  }
  if (coupon.min_order_amount && amount < Number(coupon.min_order_amount)) {
    return {
      valid: false,
      message: `A minimum booking of ৳${Number(coupon.min_order_amount).toLocaleString()} is required for this coupon.`,
    }
  }
  if (field && coupon.applicable_fields?.length && !coupon.applicable_fields.includes(field.id)) {
    return { valid: false, message: 'This coupon is not valid for the selected arena.' }
  }
  if (field && coupon.applicable_sports?.length && !coupon.applicable_sports.includes(field.sport_type)) {
    return { valid: false, message: 'This coupon is not valid for this sport.' }
  }

  let discount =
    coupon.discount_type === 'percentage'
      ? (amount * Number(coupon.discount_value)) / 100
      : Number(coupon.discount_value)
  if (coupon.max_discount && discount > Number(coupon.max_discount)) discount = Number(coupon.max_discount)
  discount = Math.round(Math.max(0, Math.min(discount, amount)))

  return { valid: true, discount, coupon }
}

export async function incrementCouponUsage(supabase: SupabaseClient, coupon: Coupon) {
  await supabase
    .from('coupons')
    .update({ used_count: (coupon.used_count || 0) + 1 })
    .eq('id', coupon.id)
}

/**
 * Creates/updates the customer profile (name/email only). Booking counts and spend are
 * maintained by the `trigger_customer_upsert` database trigger on each new booking.
 */
export async function upsertCustomer(
  supabase: SupabaseClient,
  name: string,
  phone: string,
  email?: string | null
): Promise<string | null> {
  const payload: Record<string, unknown> = {
    name: name.trim(),
    phone: normalizePhone(phone),
    updated_at: new Date().toISOString(),
  }
  if (email && email.trim()) payload.email = email.trim()
  const { data } = await supabase.from('customers').upsert(payload, { onConflict: 'phone' }).select('id').maybeSingle()
  return data?.id || null
}

/**
 * Writes slot rows for the next `days` days so the schedule is persisted in the database.
 * Existing rows (booked, blocked, price overrides) are never modified — only missing slots
 * are inserted. Booking itself does not depend on this (slots are computed on the fly);
 * it keeps the DB in sync for reporting and the admin tools.
 */
export async function materializeSlots(
  supabase: SupabaseClient,
  field: Field,
  fromDate: string,
  days: number
): Promise<number> {
  if (field.status === 'inactive') return 0
  const rows: Record<string, unknown>[] = []
  for (let i = 0; i < days; i++) {
    const date = addDaysToDateStr(fromDate, i)
    for (const slot of generateSlotsForDate({ field: { ...field, status: 'active' }, date })) {
      rows.push({
        field_id: field.id,
        slot_date: date,
        start_time: slot.start_time,
        end_time: slot.end_time,
        price: slot.price,
        tier: slot.tier,
        status: 'available',
      })
    }
  }

  let written = 0
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500)
    const { error } = await supabase
      .from('slots')
      .upsert(batch, { onConflict: 'field_id,slot_date,start_time', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
    written += batch.length
  }
  return written
}

let lastHorizonCheck = 0

/**
 * Keeps slot rows written for the whole booking window for every bookable arena, topping up
 * only the missing tail, and clears out open rows that no longer fit the schedule (old slot
 * lengths, dates past the window). Called by the daily cron job and (throttled) after slot
 * lookups, so it runs entirely on its own — admins never have to touch it.
 */
export async function ensureSlotHorizon(
  supabase: SupabaseClient,
  days: number = BOOKING_WINDOW_DAYS,
  { force = false } = {}
): Promise<{ fieldId: string; written: number }[]> {
  const nowMs = Date.now()
  if (!force && nowMs - lastHorizonCheck < 6 * 60 * 60_000) return []
  lastHorizonCheck = nowMs

  const today = venueNow().date
  const lastDate = addDaysToDateStr(today, days - 1)

  // Open, un-customised rows that don't match the current grid are leftovers: remove them.
  // Booked, blocked and custom-priced rows are never touched.
  const gridList = `(${SLOT_START_TIMES.map((t) => `"${t}"`).join(',')})`
  await supabase
    .from('slots')
    .delete()
    .eq('status', 'available')
    .eq('price_override', false)
    .gte('slot_date', today)
    .not('start_time', 'in', gridList)
  await supabase
    .from('slots')
    .delete()
    .eq('status', 'available')
    .eq('price_override', false)
    .gt('slot_date', lastDate)

  const { data: fields } = await supabase.from('fields').select('*').neq('status', 'inactive')
  const results: { fieldId: string; written: number }[] = []

  for (const field of (fields || []) as Field[]) {
    const { data: latest } = await supabase
      .from('slots')
      .select('slot_date')
      .eq('field_id', field.id)
      .in('start_time', SLOT_START_TIMES)
      .lte('slot_date', lastDate)
      .order('slot_date', { ascending: false })
      .limit(1)
      .maybeSingle()

    const covered = latest?.slot_date as string | undefined
    if (covered && covered >= lastDate) continue
    const from = covered && covered >= today ? addDaysToDateStr(covered, 1) : today
    const span = Math.round((Date.parse(lastDate) - Date.parse(from)) / 86_400_000) + 1
    if (span <= 0) continue
    results.push({ fieldId: field.id, written: await materializeSlots(supabase, field, from, span) })
  }
  return results
}

/** Furthest date (inclusive) customers may book: today + 89 (a 90-day window). */
export function maxBookableDate(): string {
  return addDaysToDateStr(venueNow().date, MAX_DAYS_AHEAD)
}
