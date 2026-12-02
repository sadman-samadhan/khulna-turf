import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { getAdminUser } from '@/utils/auth'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

// GET /api/auth → current admin session (verified server-side on every call)
export async function GET() {
  const adminUser = await getAdminUser()
  if (!adminUser) {
    return NextResponse.json({ authenticated: false, adminUser: null }, { status: 401 })
  }
  return NextResponse.json({ authenticated: true, adminUser })
}

// POST /api/auth → { action: 'login', email, password } | { action: 'logout' }
export async function POST(request: NextRequest) {
  try {
    const { action = 'login', email, password } = await request.json()
    const supabase = await createClient()

    if (action === 'logout') {
      await supabase.auth.signOut()
      return NextResponse.json({ success: true })
    }

    if (action !== 'login') {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    }

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email).trim().toLowerCase(),
      password: String(password),
    })

    if (error) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
    }

    const adminUser = await getAdminUser(data.user)
    if (!adminUser) {
      await supabase.auth.signOut()
      return NextResponse.json(
        { error: 'Access denied: this account is not an active administrator.' },
        { status: 403 }
      )
    }

    return NextResponse.json({ success: true, adminUser })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, 'Authentication failed') }, { status: 500 })
  }
}
