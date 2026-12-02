import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { getField } from '@/utils/data'
import { claimSlots, reclaimSlotIds, releaseBookingSlots, returnCouponUse, upsertCustomer } from '@/utils/bookingEngine'
import { isValidBdPhone, normalizePhone, timeToMinutes } from '@/utils/time'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Columns safe to show a customer on their confirmation page (no notes, no other customers' data)
const PUBLIC_BOOKING_COLUMNS =
  'id, field_id, customer_name, customer_phone, booking_date, start_time, end_time, total_price, advance_fee, advance_paid, remaining_amount, remaining_payment_status, discount_amount, coupon_code, payment_method, payment_status, status, combo_offer_id, payment_details, created_at, field:fields(name, sport_type)'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const bookingId = searchParams.get('id')

    // Public: a single booking by its (unguessable) id, for the confirmation page
    if (bookingId) {
      if (!UUID_RE.test(bookingId) || !isSupabaseConfigured()) {
        return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
      }
      const { data } = await createAdminClient().from('bookings').select(PUBLIC_BOOKING_COLUMNS).eq('id', bookingId).maybeSingle()
      if (!data) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
      const details = (data.payment_details || {}) as Record<string, unknown>
      return NextResponse.json({
        ...data,
        // Mask the phone and keep only the receipt-relevant payment details
        customer_phone: String(data.customer_phone || '').replace(/^(\d{3})\d+(\d{3})$/, '$1•••••$2'),
        payment_details: { trx_id: details.trx_id || details.transaction_id || null, slots: details.slots || [] },
      })
    }

    const auth = await requireAdmin()
    if ('response' in auth) return auth.response

    const supabase = createAdminClient()
    const status = searchParams.get('status')
    const date = searchParams.get('date')
    const fieldId = searchParams.get('field_id')
    const limit = Math.min(Number(searchParams.get('limit')) || 1000, 5000)

    let query = supabase
      .from('bookings')
      .select('*, field:fields(name, sport_type)')
      .order('created_at', { ascending: false })
      .limit(limit)

    if (status && status !== 'all') query = query.eq('status', status)
    if (date) query = query.eq('booking_date', date)
    if (fieldId && fieldId !== 'all') query = query.eq('field_id', fieldId)

    const { data, error } = await query
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data || [])
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

// POST /api/bookings — counter / phone booking created by an admin
export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response

  const supabase = createAdminClient()
  let claimedIds: string[] = []

  try {
    const body = await request.json()
    const {
      field_id,
      slots = [],
      customer_name,
      customer_phone,
      customer_email,
      custom_total, // optional admin price override for the whole booking
      advance_amount, // optional admin override for the advance
      payment_option = 'advance_cash', // 'full_cash' | 'advance_cash' | 'manual_bkash' | 'unpaid'
      trx_id,
      admin_notes,
      source = 'admin',
    } = body

    const name = String(customer_name || '').trim()
    const phone = normalizePhone(customer_phone)
    if (!name) return NextResponse.json({ error: 'Customer name is required.' }, { status: 400 })
    if (!isValidBdPhone(phone)) return NextResponse.json({ error: 'Enter a valid 11-digit mobile number.' }, { status: 400 })

    const field = field_id ? await getField(field_id) : null
    if (!field) return NextResponse.json({ error: 'Arena not found.' }, { status: 404 })

    if (!Array.isArray(slots) || slots.length === 0) {
      return NextResponse.json({ error: 'Select at least one slot.' }, { status: 400 })
    }
    const date = slots[0].slot_date
    if (slots.some((s: { slot_date: string }) => s.slot_date !== date)) {
      return NextResponse.json({ error: 'All slots in one booking must be on the same date.' }, { status: 400 })
    }

    const claim = await claimSlots(
      supabase,
      slots.map((s: { start_time: string }) => ({ field, date, start_time: s.start_time })),
      { allowPast: true } // staff may record a walk-in that already started
    )
    if (!claim.ok) return NextResponse.json({ error: claim.error }, { status: claim.status })
    claimedIds = claim.slots.map((s) => s.id)

    const sorted = [...claim.slots].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
    const computedTotal = sorted.reduce((sum, s) => sum + s.price, 0)
    const total = custom_total !== undefined && custom_total !== '' && custom_total !== null ? Math.max(0, Number(custom_total)) : computedTotal

    let advance =
      advance_amount !== undefined && advance_amount !== '' && advance_amount !== null
        ? Number(advance_amount)
        : Number(field.advance_fee ?? 500)
    advance = Math.min(Math.max(0, advance), total)

    const fullyPaid = payment_option === 'full_cash'
    const advancePaid = payment_option !== 'unpaid'
    if (fullyPaid) advance = total
    const remaining = Math.max(0, total - advance)

    const customerId = await upsertCustomer(supabase, name, phone, customer_email)

    const { data, error } = await supabase
      .from('bookings')
      .insert({
        field_id: field.id,
        slot_id: sorted[0].id,
        slot_ids: claimedIds,
        customer_id: customerId,
        customer_name: name,
        customer_phone: phone,
        customer_email: customer_email?.trim() || null,
        booking_date: date,
        start_time: sorted[0].start_time,
        end_time: sorted[sorted.length - 1].end_time,
        total_price: total,
        advance_fee: advance,
        advance_paid: advancePaid,
        remaining_amount: remaining,
        remaining_payment_method: 'CASH',
        remaining_payment_status: remaining === 0 && advancePaid ? 'Paid' : 'Pending',
        payment_method: payment_option === 'manual_bkash' ? 'BKASH_PERSONAL' : 'CASH',
        payment_status: advancePaid ? 'Paid' : 'Pending',
        status: 'confirmed',
        is_admin_booking: true,
        source: source === 'phone' ? 'phone' : 'admin',
        admin_notes: String(admin_notes || '').trim() || null,
        payment_details: {
          gross_total: computedTotal,
          trx_id: trx_id ? String(trx_id).trim().toUpperCase() : undefined,
          recorded_by: auth.admin.email,
        },
      })
      .select('*, field:fields(name, sport_type)')
      .single()

    if (error) {
      await releaseBookingSlots(supabase, { slot_ids: claimedIds })
      return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    }

    if (advancePaid && advance > 0) {
      await supabase.from('payments').insert({
        booking_id: data.id,
        payment_method: payment_option === 'manual_bkash' ? 'BKASH_PERSONAL' : 'CASH',
        amount: advance,
        trx_id: trx_id ? String(trx_id).trim().toUpperCase() : null,
        status: 'completed',
        bkash_payload: { recorded_by: auth.admin.email, type: fullyPaid ? 'full_payment' : 'advance_payment' },
      })
    }

    return NextResponse.json(data)
  } catch (error) {
    if (claimedIds.length) await releaseBookingSlots(supabase, { slot_ids: claimedIds })
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

// PATCH /api/bookings — status / payment updates from the admin panel
export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const { id, action, status, payment_status, remaining_payment_status, advance_paid, admin_notes } = await request.json()
    if (!id) return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 })

    const { data: current } = await supabase.from('bookings').select('*').eq('id', id).maybeSingle()
    if (!current) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 })

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }

    // Named actions keep the payment bookkeeping consistent
    if (action === 'verify_advance') {
      Object.assign(updates, { advance_paid: true, payment_status: 'Paid', status: current.status === 'pending' ? 'confirmed' : current.status })
      if (Number(current.remaining_amount || 0) === 0) updates.remaining_payment_status = 'Paid'
      await supabase.from('payments').update({ status: 'completed' }).eq('booking_id', id).eq('status', 'pending')
    } else if (action === 'collect_remaining') {
      Object.assign(updates, { advance_paid: true, payment_status: 'Paid', remaining_payment_status: 'Paid' })
      if (current.status === 'pending') updates.status = 'confirmed'
      const due = Number(current.remaining_amount || 0) + (current.advance_paid ? 0 : Number(current.advance_fee || 0))
      if (due > 0) {
        await supabase.from('payments').insert({
          booking_id: id,
          payment_method: 'CASH',
          amount: due,
          status: 'completed',
          bkash_payload: { recorded_by: auth.admin.email, type: 'matchday_payment' },
        })
      }
    } else if (action === 'reject_payment') {
      Object.assign(updates, { payment_status: 'Failed', status: 'cancelled' })
      await supabase.from('payments').update({ status: 'failed' }).eq('booking_id', id).eq('status', 'pending')
      if (current.status !== 'cancelled') await returnCouponUse(supabase, current.coupon_id)
    } else {
      if (status) updates.status = status
      if (payment_status) updates.payment_status = payment_status
      if (remaining_payment_status) updates.remaining_payment_status = remaining_payment_status
      if (advance_paid !== undefined) updates.advance_paid = !!advance_paid
    }
    if (admin_notes !== undefined) updates.admin_notes = admin_notes

    const newStatus = (updates.status as string) || current.status
    const slotIds = [current.slot_id, ...(current.slot_ids || [])].filter(Boolean) as string[]

    if (current.status !== 'cancelled' && newStatus === 'cancelled') {
      await releaseBookingSlots(supabase, current)
    } else if (current.status === 'cancelled' && newStatus !== 'cancelled') {
      const ok = await reclaimSlotIds(supabase, Array.from(new Set(slotIds)))
      if (!ok) {
        return NextResponse.json({ error: 'Cannot restore: the slot has been booked by someone else.' }, { status: 409 })
      }
    }

    const { data, error } = await supabase
      .from('bookings')
      .update(updates)
      .eq('id', id)
      .select('*, field:fields(name, sport_type)')
      .single()

    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
