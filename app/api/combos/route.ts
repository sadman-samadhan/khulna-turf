import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { getCombo, getCombos } from '@/utils/data'
import { ComboSlot } from '@/types/turf'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

// GET /api/combos            → active combos (public)
// GET /api/combos?id=…       → one combo (public, active only unless admin)
// GET /api/combos?all=true   → all combos (admin)
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const all = searchParams.get('all') === 'true'
  const comboId = searchParams.get('id')

  try {
    if (comboId) {
      const combo = await getCombo(comboId)
      if (!combo || !combo.is_active) return NextResponse.json({ error: 'Combo not found' }, { status: 404 })
      return NextResponse.json(combo)
    }

    if (all) {
      const auth = await requireAdmin()
      if ('response' in auth) return auth.response
    }
    return NextResponse.json(await getCombos({ includeInactive: all }))
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

function cleanSlots(slots: unknown): ComboSlot[] | null {
  if (!Array.isArray(slots) || slots.length === 0) return null
  const out: ComboSlot[] = []
  for (const s of slots) {
    if (!s?.field_id) return null
    out.push({
      field_id: String(s.field_id),
      duration_minutes: Number(s.duration_minutes) || 60,
      label: String(s.label || '').trim() || 'Activity',
    })
  }
  return out
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const body = await request.json()
    const { name, description, combo_price, original_price, advance_fee = 500, is_active = true, display_order = 0 } = body
    const slots = cleanSlots(body.slots)

    if (!name?.trim() || !(Number(combo_price) > 0) || !(Number(original_price) > 0) || !slots) {
      return NextResponse.json(
        { error: 'Name, prices, and at least one activity with an arena are required.' },
        { status: 400 }
      )
    }

    const { data, error } = await createAdminClient()
      .from('combo_offers')
      .insert({
        name: name.trim(),
        description: description?.trim() || null,
        slots,
        combo_price: Number(combo_price),
        original_price: Number(original_price),
        advance_fee: Math.max(0, Number(advance_fee) || 0),
        is_active: !!is_active,
        display_order: Number(display_order || 0),
      })
      .select()
      .single()

    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const { id, ...body } = await request.json()
    if (!id) return NextResponse.json({ error: 'Combo ID is required.' }, { status: 400 })

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
    for (const key of ['name', 'description', 'combo_price', 'original_price', 'advance_fee', 'is_active', 'display_order']) {
      if (body[key] !== undefined) updates[key] = body[key]
    }
    if (body.slots !== undefined) {
      const slots = cleanSlots(body.slots)
      if (!slots) return NextResponse.json({ error: 'Each activity needs an arena.' }, { status: 400 })
      updates.slots = slots
    }

    const { data, error } = await createAdminClient().from('combo_offers').update(updates).eq('id', id).select().single()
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
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Combo ID is required.' }, { status: 400 })
    const { error } = await createAdminClient().from('combo_offers').delete().eq('id', id)
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
