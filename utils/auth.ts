import { NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/utils/supabase/server'
import { AdminUser } from '@/types/turf'

type Role = AdminUser['role']

/** The account that is always allowed in as superadmin once it signs in with Supabase Auth. */
export const BOOTSTRAP_SUPERADMIN_EMAIL = (
  process.env.SUPERADMIN_EMAIL || 'sadman.sakib0008@gmail.com'
).toLowerCase()

type AuthUser = { id: string; email?: string; user_metadata?: Record<string, unknown> }

/** Resolves the signed-in Supabase user (or the one passed in) to an active admin_users record, or null. */
export async function getAdminUser(knownUser?: AuthUser | null): Promise<AdminUser | null> {
  try {
    let user = knownUser
    if (!user) {
      const supabase = await createClient()
      user = (await supabase.auth.getUser()).data.user
    }
    if (!user?.email) return null

    const email = user.email.toLowerCase()
    const admin = createAdminClient()
    const { data: record } = await admin.from('admin_users').select('*').eq('email', email).maybeSingle()

    if (record) {
      if (!record.is_active) return null
      if (!record.auth_user_id) {
        await admin.from('admin_users').update({ auth_user_id: user.id }).eq('id', record.id)
      }
      return record as AdminUser
    }

    if (email === BOOTSTRAP_SUPERADMIN_EMAIL) {
      const { data: created } = await admin
        .from('admin_users')
        .upsert(
          { auth_user_id: user.id, email, name: String(user.user_metadata?.name || 'Superadmin'), role: 'superadmin', is_active: true },
          { onConflict: 'email' }
        )
        .select()
        .maybeSingle()
      return (created as AdminUser) || {
        id: user.id,
        auth_user_id: user.id,
        email,
        name: 'Superadmin',
        role: 'superadmin',
        is_active: true,
      }
    }

    return null
  } catch (err) {
    console.error('Admin lookup failed:', err)
    return null
  }
}

/**
 * Guard for admin-only route handlers.
 *   const auth = await requireAdmin(); if ('response' in auth) return auth.response
 */
export async function requireAdmin(
  roles: Role[] = ['superadmin', 'admin', 'staff']
): Promise<{ admin: AdminUser } | { response: NextResponse }> {
  const admin = await getAdminUser()
  if (!admin) {
    return { response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }) }
  }
  if (!roles.includes(admin.role)) {
    return { response: NextResponse.json({ error: 'You do not have permission for this action.' }, { status: 403 }) }
  }
  return { admin }
}
