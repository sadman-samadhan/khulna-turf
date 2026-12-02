import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/server'
import { requireAdmin, BOOTSTRAP_SUPERADMIN_EMAIL } from '@/utils/auth'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

const ROLES = ['superadmin', 'admin', 'staff']

export async function GET() {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response

  const { data, error } = await createAdminClient().from('admin_users').select('*').order('created_at', { ascending: true })
  if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  return NextResponse.json(data || [])
}

// Only superadmins can grant, change or revoke admin access
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(['superadmin'])
  if ('response' in auth) return auth.response

  try {
    const { email, name = '', role = 'admin' } = await request.json()
    const cleanEmail = String(email || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'A valid email is required.' }, { status: 400 })
    }
    if (!ROLES.includes(role)) return NextResponse.json({ error: 'Invalid role.' }, { status: 400 })

    const { data, error } = await createAdminClient()
      .from('admin_users')
      .insert({ email: cleanEmail, name: String(name).trim(), role, is_active: true })
      .select()
      .single()

    if (error) {
      const msg = error.code === '23505' ? 'This email is already an administrator.' : error.message
      return NextResponse.json({ error: msg }, { status: 500 })
    }
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(['superadmin'])
  if ('response' in auth) return auth.response

  try {
    const { id, role, is_active, name } = await request.json()
    if (!id) return NextResponse.json({ error: 'Admin User ID is required.' }, { status: 400 })

    const supabase = createAdminClient()
    const { data: target } = await supabase.from('admin_users').select('email').eq('id', id).maybeSingle()
    if (!target) return NextResponse.json({ error: 'Admin user not found.' }, { status: 404 })
    if (target.email === BOOTSTRAP_SUPERADMIN_EMAIL || target.email === auth.admin.email) {
      if (role !== undefined || is_active === false) {
        return NextResponse.json({ error: 'You cannot demote or deactivate this account.' }, { status: 400 })
      }
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (role !== undefined) {
      if (!ROLES.includes(role)) return NextResponse.json({ error: 'Invalid role.' }, { status: 400 })
      updates.role = role
    }
    if (is_active !== undefined) updates.is_active = !!is_active
    if (name !== undefined) updates.name = String(name).trim()

    const { data, error } = await supabase.from('admin_users').update(updates).eq('id', id).select().single()
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin(['superadmin'])
  if ('response' in auth) return auth.response

  try {
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Admin User ID is required.' }, { status: 400 })

    const supabase = createAdminClient()
    const { data: target } = await supabase.from('admin_users').select('email').eq('id', id).maybeSingle()
    if (target?.email === BOOTSTRAP_SUPERADMIN_EMAIL || target?.email === auth.admin.email) {
      return NextResponse.json({ error: 'This account cannot be removed.' }, { status: 400 })
    }

    const { error } = await supabase.from('admin_users').delete().eq('id', id)
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
