import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { getFields } from '@/utils/data'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

const EDITABLE_COLUMNS = [
  'name',
  'sport_type',
  'description',
  'size',
  'hourly_rate',
  'status',
  'cover_image_url',
  'images',
  'amenities',
  'display_order',
  'advance_fee',
  'rules',
  'dimensions',
  'off_peak_price',
  'on_peak_price',
  'super_peak_price',
  'tier_settings',
] as const

const NUMERIC_COLUMNS = new Set([
  'hourly_rate',
  'display_order',
  'advance_fee',
  'off_peak_price',
  'on_peak_price',
  'super_peak_price',
])

function pickFieldColumns(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  for (const key of EDITABLE_COLUMNS) {
    if (body[key] === undefined) continue
    out[key] = NUMERIC_COLUMNS.has(key) ? Number(body[key]) : body[key]
  }
  return out
}

// GET /api/fields[?sport=football][&all=true]  (all=true includes inactive arenas; admin only)
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const sport = searchParams.get('sport')
  const includeInactive = searchParams.get('all') === 'true'

  if (includeInactive) {
    const auth = await requireAdmin()
    if ('response' in auth) return auth.response
  }

  try {
    let fields = await getFields({ includeInactive })
    if (sport && sport !== 'all') fields = fields.filter((f) => f.sport_type === sport)
    return NextResponse.json(fields)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const body = await request.json()
    const fields = pickFieldColumns(body)

    if (!fields.name || !(Number(fields.hourly_rate) > 0)) {
      return NextResponse.json({ error: 'Name and a positive hourly rate are required.' }, { status: 400 })
    }

    const sportType = (fields.sport_type as string) || 'football'
    const baseRate = Number(fields.hourly_rate)

    const { data, error } = await supabase
      .from('fields')
      .insert({
        sport_type: sportType,
        // Fixed venue schedule (see utils/slotGenerator.ts): 1.5-hour slots, round the clock
        slot_duration_minutes: 90,
        opening_time: '00:00:00',
        closing_time: '24:00:00',
        off_peak_price: Math.round(baseRate * 0.75),
        on_peak_price: baseRate,
        super_peak_price: Math.round(baseRate * 1.25),
        tier_settings: {
          off_peak: { start_time: '06:00', end_time: '16:00' },
          on_peak: { start_time: '16:00', end_time: '24:00' },
          super_peak: { weekend_days: [5, 6], start_time: '16:00', end_time: '24:00' },
        },
        advance_fee: 500,
        rules: '',
        dimensions: {},
        status: 'active',
        cover_image_url: '/images/hero_turf.jpg',
        images: [],
        amenities: [],
        display_order: 0,
        ...fields,
      })
      .select()
      .single()

    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const body = await request.json()
    if (!body.id) return NextResponse.json({ error: 'Field ID is required.' }, { status: 400 })

    const { data, error } = await supabase
      .from('fields')
      .update({ ...pickFieldColumns(body), updated_at: new Date().toISOString() })
      .eq('id', body.id)
      .select()
      .single()

    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Field ID is required.' }, { status: 400 })

    // bookings.field_id cascades on delete, so deleting an arena would wipe its booking history
    const { count } = await supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('field_id', id)
    if (count && count > 0) {
      return NextResponse.json(
        { error: `This arena has ${count} booking(s) on record. Set its status to "Inactive" instead of deleting it.` },
        { status: 409 }
      )
    }

    const { error } = await supabase.from('fields').delete().eq('id', id)
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
