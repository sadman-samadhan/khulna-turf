import { NextRequest, NextResponse, after } from 'next/server'
import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { getField } from '@/utils/data'
import { generateSlotsForDate, isVirtualSlotId } from '@/utils/slotGenerator'
import { ensureSlotHorizon, expireStaleHolds, loadSchedule } from '@/utils/bookingEngine'
import { venueNow } from '@/utils/time'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// GET /api/slots?field_id=…&date=YYYY-MM-DD → full live schedule for that day (public)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const fieldId = searchParams.get('field_id')
    const date = searchParams.get('date')

    if (!fieldId || !date || !DATE_RE.test(date)) {
      return NextResponse.json({ error: 'field_id and date (YYYY-MM-DD) are required.' }, { status: 400 })
    }

    const field = await getField(fieldId)
    if (!field) return NextResponse.json({ error: 'Arena not found.' }, { status: 404 })

    if (!isSupabaseConfigured()) {
      return NextResponse.json(generateSlotsForDate({ field, date }))
    }

    const supabase = createAdminClient()
    await expireStaleHolds(supabase)

    // Self-maintaining schedule: top up / tidy slot rows in the background (throttled to every 6h)
    after(async () => {
      try {
        await ensureSlotHorizon(supabase)
      } catch (err) {
        console.error('Slot horizon top-up failed:', err)
      }
    })

    return NextResponse.json(await loadSchedule(supabase, field, date))
  } catch (error) {
    console.error('Error fetching slots:', error)
    return NextResponse.json({ error: 'Could not load slots.' }, { status: 500 })
  }
}

// POST /api/slots — admin: save an arena's prices and peak windows (slot length and hours are fixed)
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const body = await request.json()

    if (body.action === 'save_slot_settings') {
      const {
        field_id,
        off_peak_price,
        on_peak_price,
        super_peak_price,
        tier_settings,
      } = body

      if (!field_id) return NextResponse.json({ error: 'field_id is required' }, { status: 400 })

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (off_peak_price !== undefined) updates.off_peak_price = Number(off_peak_price)
      if (on_peak_price !== undefined) updates.on_peak_price = Number(on_peak_price)
      if (super_peak_price !== undefined) updates.super_peak_price = Number(super_peak_price)
      if (tier_settings) updates.tier_settings = tier_settings

      const { data: field, error } = await supabase.from('fields').update(updates).eq('id', field_id).select().maybeSingle()
      if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
      if (!field) return NextResponse.json({ error: 'Arena not found.' }, { status: 404 })

      // Drop future unbooked, non-overridden rows so the new prices apply immediately
      // (the background upkeep rewrites them).
      await supabase
        .from('slots')
        .delete()
        .eq('field_id', field.id)
        .eq('status', 'available')
        .eq('price_override', false)
        .gte('slot_date', venueNow().date)

      return NextResponse.json({ success: true, field })
    }

    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

// PUT /api/slots — admin override for one slot (block, maintenance, custom price)
export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const { id, field_id, slot_date, start_time, end_time, status, price, tier, price_override } = await request.json()

    if (status === 'booked') {
      return NextResponse.json({ error: 'Slots become booked through bookings, not manually.' }, { status: 400 })
    }

    const updates: Record<string, unknown> = {}
    if (status) updates.status = status
    if (price !== undefined && price !== null && price !== '') updates.price = Number(price)
    if (tier) updates.tier = tier
    if (price_override !== undefined) updates.price_override = !!price_override

    if (isVirtualSlotId(id)) {
      if (!field_id || !slot_date || !start_time || !end_time) {
        return NextResponse.json({ error: 'Missing slot details.' }, { status: 400 })
      }
      const { data, error } = await supabase
        .from('slots')
        .upsert(
          { field_id, slot_date, start_time, end_time, status: 'available', price: Number(price) || 0, tier: tier || 'on_peak', ...updates },
          { onConflict: 'field_id,slot_date,start_time' }
        )
        .select()
        .maybeSingle()
      if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
      return NextResponse.json(data)
    }

    // Never silently change a slot that a booking currently holds
    const { data: existing } = await supabase.from('slots').select('status').eq('id', id).maybeSingle()
    if (!existing) return NextResponse.json({ error: 'Slot not found.' }, { status: 404 })
    if (existing.status === 'booked' && status && status !== 'booked') {
      return NextResponse.json({ error: 'This slot is booked. Cancel the booking first.' }, { status: 409 })
    }

    const { data, error } = await supabase.from('slots').update(updates).eq('id', id).select().maybeSingle()
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

// DELETE /api/slots?id=… — remove an override row (the slot falls back to the computed schedule)
export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Slot ID is required' }, { status: 400 })
    if (isVirtualSlotId(id)) return NextResponse.json({ success: true })

    const { error } = await supabase.from('slots').delete().eq('id', id).neq('status', 'booked')
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
