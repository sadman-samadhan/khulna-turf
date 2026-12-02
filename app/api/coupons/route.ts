import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { evaluateCoupon } from '@/utils/bookingEngine'
import { getField } from '@/utils/data'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

// GET /api/coupons?code=X&amount=N[&field_id=…] → public coupon preview
// GET /api/coupons                               → admin list
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')

  try {
    if (code) {
      if (!isSupabaseConfigured()) {
        return NextResponse.json({ valid: false, message: 'Coupons are unavailable in demo mode.' }, { status: 400 })
      }
      const fieldId = searchParams.get('field_id')
      const field = fieldId ? await getField(fieldId) : null
      const result = await evaluateCoupon(createAdminClient(), code, Number(searchParams.get('amount') || 0), field)
      if (!result.valid) return NextResponse.json({ valid: false, message: result.message }, { status: 400 })
      return NextResponse.json({
        valid: true,
        discount_amount: result.discount,
        coupon: { code: result.coupon.code, description: result.coupon.description },
      })
    }

    const auth = await requireAdmin()
    if ('response' in auth) return auth.response

    const { data, error } = await createAdminClient().from('coupons').select('*').order('created_at', { ascending: false })
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data || [])
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const body = await request.json()
    const {
      code,
      description,
      discount_type = 'fixed',
      discount_value,
      min_order_amount = 0,
      max_discount,
      applicable_fields = [],
      applicable_sports = [],
      usage_limit = 0,
      valid_from,
      valid_until,
      is_active = true,
    } = body

    const value = Number(discount_value)
    if (!code || !String(code).trim() || !(value > 0)) {
      return NextResponse.json({ error: 'A code and a positive discount value are required.' }, { status: 400 })
    }
    if (discount_type === 'percentage' && value > 100) {
      return NextResponse.json({ error: 'A percentage discount cannot exceed 100%.' }, { status: 400 })
    }

    const { data, error } = await createAdminClient()
      .from('coupons')
      .insert({
        code: String(code).trim().toUpperCase(),
        description: description?.trim() || null,
        discount_type: discount_type === 'percentage' ? 'percentage' : 'fixed',
        discount_value: value,
        min_order_amount: Number(min_order_amount || 0),
        max_discount: max_discount ? Number(max_discount) : null,
        applicable_fields,
        applicable_sports,
        usage_limit: Number(usage_limit || 0),
        valid_from: valid_from || new Date().toISOString(),
        valid_until: valid_until || null,
        is_active: !!is_active,
      })
      .select()
      .single()

    if (error) {
      const msg = error.code === '23505' ? 'A coupon with this code already exists.' : error.message
      return NextResponse.json({ error: msg }, { status: 500 })
    }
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
    if (!id) return NextResponse.json({ error: 'Coupon ID is required.' }, { status: 400 })

    const allowed = [
      'code',
      'description',
      'discount_type',
      'discount_value',
      'min_order_amount',
      'max_discount',
      'applicable_fields',
      'applicable_sports',
      'usage_limit',
      'valid_from',
      'valid_until',
      'is_active',
    ]
    const updates: Record<string, unknown> = {}
    for (const key of allowed) if (body[key] !== undefined) updates[key] = body[key]
    if (typeof updates.code === 'string') updates.code = updates.code.trim().toUpperCase()

    const { data, error } = await createAdminClient().from('coupons').update(updates).eq('id', id).select().single()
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
    if (!id) return NextResponse.json({ error: 'Coupon ID is required.' }, { status: 400 })
    const { error } = await createAdminClient().from('coupons').delete().eq('id', id)
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
