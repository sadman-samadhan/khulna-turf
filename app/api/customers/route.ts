import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { getAdminUser, requireAdmin } from '@/utils/auth'
import { isValidBdPhone, normalizePhone } from '@/utils/time'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

// GET /api/customers?phone=01…  → returning-player lookup (public sees first name only; admins see the profile)
// GET /api/customers[?q=…]       → admin list / search
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const phone = searchParams.get('phone')

  try {
    if (phone) {
      const clean = normalizePhone(phone)
      if (!isValidBdPhone(clean) || !isSupabaseConfigured()) {
        return NextResponse.json({ found: false }, { status: 404 })
      }
      const { data } = await createAdminClient().from('customers').select('*').eq('phone', clean).maybeSingle()
      if (!data) return NextResponse.json({ found: false }, { status: 404 })

      const admin = await getAdminUser()
      if (admin) return NextResponse.json({ ...data, found: true })

      // Anyone can type a phone number here, so don't reveal more than a greeting needs
      return NextResponse.json({ found: true, name: String(data.name || '').split(' ')[0] })
    }

    const auth = await requireAdmin()
    if ('response' in auth) return auth.response

    let query = createAdminClient().from('customers').select('*').order('total_spent', { ascending: false }).limit(2000)
    const q = searchParams.get('q')?.replace(/[%,()]/g, '').trim()
    if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%`)

    const { data, error } = await query
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data || [])
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response

  try {
    const { name, phone, email, notes, tags } = await request.json()
    const clean = normalizePhone(phone)
    if (!name?.trim() || !isValidBdPhone(clean)) {
      return NextResponse.json({ error: 'Name and a valid phone number are required.' }, { status: 400 })
    }

    const { data, error } = await createAdminClient()
      .from('customers')
      .upsert(
        {
          name: name.trim(),
          phone: clean,
          email: email?.trim() || null,
          notes: notes || null,
          tags: Array.isArray(tags) ? tags : ['New'],
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'phone' }
      )
      .select()
      .single()

    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response

  try {
    const { id, notes, tags, name, email } = await request.json()
    if (!id) return NextResponse.json({ error: 'Customer ID is required.' }, { status: 400 })

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (notes !== undefined) updates.notes = notes
    if (tags !== undefined) updates.tags = Array.isArray(tags) ? tags : []
    if (name !== undefined) updates.name = String(name).trim()
    if (email !== undefined) updates.email = email ? String(email).trim() : null

    const { data, error } = await createAdminClient().from('customers').update(updates).eq('id', id).select().single()
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
