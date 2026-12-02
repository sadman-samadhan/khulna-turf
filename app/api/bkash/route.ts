import { NextRequest, NextResponse } from 'next/server'
import axios from 'axios'
import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { getTurfSettings } from '@/utils/settings'
import { getCombo, getField } from '@/utils/data'
import {
  claimSlots,
  evaluateCoupon,
  expireStaleHolds,
  incrementCouponUsage,
  maxBookableDate,
  reclaimSlotIds,
  releaseBookingSlots,
  releaseSlots,
  returnCouponUse,
  upsertCustomer,
} from '@/utils/bookingEngine'
import { isValidBdPhone, normalizePhone, timeToMinutes } from '@/utils/time'
import { Coupon, Field, SlotRequest } from '@/types/turf'
import { errorMessage, errorDetails } from '@/utils/errors'

export const dynamic = 'force-dynamic'

function appUrl(request: NextRequest) {
  return process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
}

async function getBkashConfig() {
  const settings = await getTurfSettings()
  return {
    settings,
    apiUrl: settings.bkash_api_url,
    appKey: settings.bkash_app_key,
    appSecret: settings.bkash_app_secret,
    username: settings.bkash_username,
    password: settings.bkash_password,
  }
}

async function getBkashToken() {
  const cfg = await getBkashConfig()
  if (!cfg.appKey || !cfg.appSecret || !cfg.username || !cfg.password) {
    throw new Error('bKash online payment is not configured yet. Please choose another payment method.')
  }
  try {
    const response = await axios.post(
      `${cfg.apiUrl}/tokenized/checkout/token/grant`,
      { app_key: cfg.appKey, app_secret: cfg.appSecret },
      { headers: { username: cfg.username, password: cfg.password, 'Content-Type': 'application/json' }, timeout: 20000 }
    )
    if (!response.data?.id_token) throw new Error(response.data?.statusMessage || 'No token returned')
    return { token: response.data.id_token as string, cfg }
  } catch (error) {
    console.error('bKash Token Grant Error:', errorDetails(error))
    throw new Error('Could not connect to bKash. Please try again or choose another payment method.')
  }
}

// POST /api/bkash — create an online booking and start the advance payment
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Online booking is not available in demo mode.' }, { status: 503 })
  }

  const supabase = createAdminClient()
  let claimedIds: string[] = []

  try {
    const settings = await getTurfSettings()
    const body = await request.json()
    const {
      field_id,
      slots: rawSlots = [],
      customer_name,
      customer_phone,
      customer_email,
      coupon_code,
      combo_offer_id,
      payment_method = 'BKASH',
      sender_number,
      transaction_id,
      notes,
    } = body as {
      field_id?: string
      slots?: SlotRequest[]
      customer_name?: string
      customer_phone?: string
      customer_email?: string | null
      coupon_code?: string | null
      combo_offer_id?: string | null
      payment_method?: 'BKASH' | 'BKASH_PERSONAL' | 'CASH'
      sender_number?: string
      transaction_id?: string
      notes?: string | null
    }

    // ---- Validate customer & payment method ----
    const name = String(customer_name || '').trim()
    const phone = normalizePhone(customer_phone)
    if (!name || name.length > 80) return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 })
    if (!isValidBdPhone(phone)) {
      return NextResponse.json({ error: 'Please enter a valid 11-digit mobile number (01XXXXXXXXX).' }, { status: 400 })
    }

    const methodEnabled = {
      BKASH: settings.bkash_enabled && !!(settings.bkash_app_key && settings.bkash_app_secret),
      BKASH_PERSONAL: settings.bkash_personal_enabled,
      CASH: settings.cash_on_arrival_enabled,
    }
    if (!(payment_method in methodEnabled) || !methodEnabled[payment_method]) {
      return NextResponse.json({ error: 'This payment method is not available. Please choose another.' }, { status: 400 })
    }

    const isPersonal = payment_method === 'BKASH_PERSONAL'
    const isCash = payment_method === 'CASH'
    const cleanTrx = String(transaction_id || '').trim().toUpperCase()
    if (isPersonal) {
      if (!isValidBdPhone(sender_number)) {
        return NextResponse.json({ error: 'Please enter the bKash number you sent money from.' }, { status: 400 })
      }
      if (!/^[A-Z0-9]{8,12}$/.test(cleanTrx)) {
        return NextResponse.json({ error: 'Please enter a valid bKash Transaction ID (TrxID).' }, { status: 400 })
      }
      const { data: dupe } = await supabase
        .from('payments')
        .select('id')
        .eq('trx_id', cleanTrx)
        .limit(1)
      if (dupe && dupe.length > 0) {
        return NextResponse.json({ error: 'This TrxID has already been used for another booking.' }, { status: 409 })
      }
    }

    // ---- Resolve what is being booked ----
    const slots = Array.isArray(rawSlots) ? rawSlots.slice(0, 12) : []
    if (slots.length === 0) return NextResponse.json({ error: 'Please select at least one time slot.' }, { status: 400 })

    const date = slots[0].slot_date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || slots.some((s) => s.slot_date !== date)) {
      return NextResponse.json({ error: 'All slots in one booking must be on the same date.' }, { status: 400 })
    }
    if (date > maxBookableDate()) {
      return NextResponse.json({ error: 'Online booking is open up to 90 days ahead. Please pick an earlier date.' }, { status: 400 })
    }

    let primaryField: Field | null = null
    const requests: { field: Field; date: string; start_time: string }[] = []
    let combo = null

    if (combo_offer_id) {
      if (!settings.combo_offers_enabled) {
        return NextResponse.json({ error: 'Combo offers are currently unavailable.' }, { status: 400 })
      }
      combo = await getCombo(combo_offer_id)
      if (!combo || !combo.is_active) return NextResponse.json({ error: 'This combo offer is no longer available.' }, { status: 404 })
      if (slots.length !== combo.slots.length) {
        return NextResponse.json({ error: 'Please choose a time for every activity in the combo.' }, { status: 400 })
      }
      for (let i = 0; i < combo.slots.length; i++) {
        const f = await getField(combo.slots[i].field_id)
        if (!f) return NextResponse.json({ error: 'An arena in this combo no longer exists.' }, { status: 400 })
        requests.push({ field: f, date, start_time: slots[i].start_time })
      }
      primaryField = requests[0].field
    } else {
      primaryField = field_id ? await getField(field_id) : null
      if (!primaryField) return NextResponse.json({ error: 'Arena not found.' }, { status: 404 })
      const unique = Array.from(new Set(slots.map((s) => s.start_time.slice(0, 5))))
      for (const start of unique) requests.push({ field: primaryField, date, start_time: start })
    }

    await expireStaleHolds(supabase)

    // ---- Reserve the slots (atomic; fails if someone else got there first) ----
    const claim = await claimSlots(supabase, requests)
    if (!claim.ok) return NextResponse.json({ error: claim.error }, { status: claim.status })
    claimedIds = claim.slots.map((s) => s.id)

    // ---- Pricing is always computed on the server ----
    const grossTotal = combo ? Number(combo.combo_price) : claim.slots.reduce((sum, s) => sum + s.price, 0)

    let discount = 0
    let appliedCoupon: Coupon | null = null
    if (coupon_code && String(coupon_code).trim()) {
      const result = await evaluateCoupon(supabase, String(coupon_code), grossTotal, combo ? null : primaryField)
      if (!result.valid) {
        await releaseSlots(supabase, claimedIds)
        return NextResponse.json({ error: result.message }, { status: 400 })
      }
      discount = result.discount
      appliedCoupon = result.coupon
    }

    const netTotal = Math.max(0, grossTotal - discount)
    const advanceSetting = combo ? Number(combo.advance_fee ?? 500) : Number(primaryField.advance_fee ?? 500)
    const payableAdvance = Math.min(Math.max(0, advanceSetting), netTotal)
    const remainingAmount = Math.max(0, netTotal - payableAdvance)

    const sorted = [...claim.slots].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
    const customerId = await upsertCustomer(supabase, name, phone, customer_email)

    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .insert({
        field_id: primaryField.id,
        slot_id: sorted[0].id,
        slot_ids: claimedIds,
        customer_id: customerId,
        customer_name: name,
        customer_phone: phone,
        customer_email: customer_email?.trim() || null,
        booking_date: date,
        start_time: sorted[0].start_time,
        end_time: sorted.reduce((max, s) => (timeToMinutes(s.end_time, true) > timeToMinutes(max, true) ? s.end_time : max), sorted[0].end_time),
        total_price: netTotal,
        advance_fee: payableAdvance,
        advance_paid: false,
        remaining_amount: remainingAmount,
        remaining_payment_method: 'CASH',
        remaining_payment_status: remainingAmount > 0 ? 'Pending' : 'Paid',
        coupon_id: appliedCoupon?.id || null,
        coupon_code: appliedCoupon?.code || null,
        discount_amount: discount,
        combo_offer_id: combo?.id || null,
        payment_method,
        payment_status: isPersonal ? 'Pending Verification' : 'Pending',
        status: isCash ? 'confirmed' : 'pending',
        source: 'online',
        is_admin_booking: false,
        admin_notes: [combo ? `Combo: ${combo.name}` : '', String(notes || '').trim().slice(0, 300)].filter(Boolean).join(' — ') || null,
        payment_details: {
          gross_total: grossTotal,
          discount_applied: discount,
          advance_amount: payableAdvance,
          remaining_at_turf: remainingAmount,
          sender_number: isPersonal ? normalizePhone(sender_number) : '',
          transaction_id: isPersonal ? cleanTrx : '',
          slots: sorted.map((s) => ({ field_id: s.field_id, start_time: s.start_time, end_time: s.end_time, price: s.price })),
        },
      })
      .select()
      .single()

    if (bookingError || !booking) {
      console.error('Booking creation error:', bookingError)
      await releaseSlots(supabase, claimedIds)
      return NextResponse.json({ error: 'Could not save your booking. Please try again.' }, { status: 500 })
    }

    if (appliedCoupon) await incrementCouponUsage(supabase, appliedCoupon)

    const confirmationUrl = `/book/confirmation?booking_id=${booking.id}`
    const summary = { bookingId: booking.id, advanceAmount: payableAdvance, remainingAmount, totalAmount: netTotal }

    if (isPersonal) {
      await supabase.from('payments').insert({
        booking_id: booking.id,
        payment_method: 'BKASH_PERSONAL',
        amount: payableAdvance,
        trx_id: cleanTrx,
        status: 'pending',
        bkash_payload: { sender_number: normalizePhone(sender_number), transaction_id: cleanTrx, type: 'advance_payment' },
      })
      return NextResponse.json({ checkoutUrl: confirmationUrl, ...summary })
    }

    if (isCash || payableAdvance <= 0) {
      return NextResponse.json({ checkoutUrl: confirmationUrl, ...summary })
    }

    // ---- bKash tokenized checkout: charge the advance only ----
    try {
      const { token, cfg } = await getBkashToken()
      const bkashResponse = await axios.post(
        `${cfg.apiUrl}/tokenized/checkout/create`,
        {
          mode: '0011',
          payerReference: phone,
          callbackURL: `${appUrl(request)}/api/bkash?booking_id=${booking.id}`,
          amount: payableAdvance.toFixed(2),
          currency: 'BDT',
          intent: 'sale',
          merchantInvoiceNumber: booking.id.replace(/-/g, '').slice(0, 20),
        },
        {
          headers: { Authorization: token, 'X-APP-Key': cfg.appKey, 'Content-Type': 'application/json' },
          timeout: 20000,
        }
      )

      if (bkashResponse.data?.bkashURL) {
        await supabase
          .from('bookings')
          .update({ payment_details: { ...booking.payment_details, payment_id: bkashResponse.data.paymentID } })
          .eq('id', booking.id)
        return NextResponse.json({ checkoutUrl: bkashResponse.data.bkashURL, ...summary })
      }
      throw new Error(bkashResponse.data?.statusMessage || 'bKash did not return a payment URL.')
    } catch (payErr) {
      console.error('bKash create error:', errorDetails(payErr))
      await supabase
        .from('bookings')
        .update({ status: 'cancelled', payment_status: 'Failed', updated_at: new Date().toISOString() })
        .eq('id', booking.id)
      await releaseSlots(supabase, claimedIds)
      await returnCouponUse(supabase, appliedCoupon?.id)
      return NextResponse.json({ error: errorMessage(payErr, 'bKash payment could not be started.') }, { status: 502 })
    }
  } catch (error) {
    console.error('Create booking error:', errorDetails(error))
    if (claimedIds.length) await releaseSlots(supabase, claimedIds)
    return NextResponse.json({ error: 'Booking failed. Please try again.' }, { status: 500 })
  }
}

// GET /api/bkash — bKash redirects here after the customer pays (or cancels)
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const paymentID = searchParams.get('paymentID')
  const status = searchParams.get('status')
  const bookingId = searchParams.get('booking_id')
  const base = appUrl(request)
  const supabase = createAdminClient()

  if (!bookingId) return NextResponse.redirect(`${base}/book/failed?reason=MissingBookingId`)

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, status, advance_paid, slot_id, slot_ids, coupon_id, payment_details, advance_fee')
    .eq('id', bookingId)
    .maybeSingle()

  if (!booking) return NextResponse.redirect(`${base}/book/failed?reason=BookingNotFound`)

  // Already processed (e.g. the customer refreshed the callback page)
  if (booking.advance_paid) {
    return NextResponse.redirect(`${base}/book/confirmation?booking_id=${bookingId}`)
  }

  const failBooking = async (reason: string, details?: Record<string, unknown>) => {
    if (booking.status === 'pending') {
      await supabase
        .from('bookings')
        .update({
          status: 'cancelled',
          payment_status: 'Failed',
          updated_at: new Date().toISOString(),
          ...(details ? { payment_details: { ...booking.payment_details, failure: details } } : {}),
        })
        .eq('id', bookingId)
      await releaseBookingSlots(supabase, booking)
      await returnCouponUse(supabase, booking.coupon_id)
    }
    return NextResponse.redirect(`${base}/book/failed?booking_id=${bookingId}&reason=${encodeURIComponent(reason)}`)
  }

  if (status !== 'success' || !paymentID) {
    return failBooking(status === 'cancel' ? 'PaymentCancelled' : status === 'failure' ? 'PaymentFailed' : 'PaymentCancelled')
  }

  try {
    const { token, cfg } = await getBkashToken()
    const executeResponse = await axios.post(
      `${cfg.apiUrl}/tokenized/checkout/execute`,
      { paymentID },
      { headers: { Authorization: token, 'X-APP-Key': cfg.appKey, 'Content-Type': 'application/json' }, timeout: 30000 }
    )
    const result = executeResponse.data

    if (result.statusCode === '0000' && result.transactionStatus === 'Completed') {
      if (booking.status === 'cancelled') {
        // Payment landed after the hold expired: try to restore the slots, otherwise flag for refund
        const restored = await reclaimSlotIds(supabase, [booking.slot_id, ...(booking.slot_ids || [])].filter(Boolean) as string[])
        if (!restored) {
          await supabase
            .from('bookings')
            .update({
              payment_status: 'Refunded',
              admin_notes: `bKash payment ${result.trxID} received after the slot was released — refund required.`,
              payment_details: { ...booking.payment_details, trx_id: result.trxID, payment_id: result.paymentID, payload: result },
            })
            .eq('id', bookingId)
          return NextResponse.redirect(`${base}/book/failed?booking_id=${bookingId}&reason=SlotExpired`)
        }
      }

      await supabase
        .from('bookings')
        .update({
          advance_paid: true,
          payment_status: 'Paid',
          status: 'confirmed',
          updated_at: new Date().toISOString(),
          payment_details: {
            ...booking.payment_details,
            trx_id: result.trxID,
            payment_id: result.paymentID,
            advance_amount_paid: Number(result.amount),
            customer_bkash_number: result.customerMsisdn,
          },
        })
        .eq('id', bookingId)

      await supabase.from('payments').insert({
        booking_id: bookingId,
        payment_method: 'BKASH',
        amount: Number(result.amount),
        trx_id: result.trxID,
        payment_id: result.paymentID,
        status: 'completed',
        bkash_payload: result,
      })

      return NextResponse.redirect(`${base}/book/confirmation?booking_id=${bookingId}`)
    }

    console.error('bKash execution failure:', result)
    return failBooking(result.statusMessage || 'ExecutionFailed', result)
  } catch (error) {
    console.error('bKash execute exception:', errorDetails(error))
    return failBooking('ServerError')
  }
}
