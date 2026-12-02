import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { getTurfSettings, toPublicSettings, defaultSettings } from '@/utils/settings'
import { TurfSettings } from '@/types/settings'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

// GET /api/settings            → public settings (bKash merchant credentials removed)
// GET /api/settings?scope=admin → full settings (admin only)
export async function GET(request: NextRequest) {
  const scope = new URL(request.url).searchParams.get('scope')
  try {
    const settings = await getTurfSettings()
    if (scope === 'admin') {
      const auth = await requireAdmin(['superadmin', 'admin'])
      if ('response' in auth) return auth.response
      return NextResponse.json(settings)
    }
    return NextResponse.json(toPublicSettings(settings))
  } catch {
    return NextResponse.json(toPublicSettings(defaultSettings))
  }
}

const STRING_KEYS: (keyof TurfSettings)[] = [
  'site_name',
  'site_tagline',
  'phone',
  'whatsapp',
  'address',
  'google_maps_url',
  'facebook_url',
  'operating_hours',
  'bkash_api_url',
  'bkash_app_key',
  'bkash_app_secret',
  'bkash_username',
  'bkash_password',
  'bkash_personal_number',
  'bkash_personal_name',
  'bkash_personal_qr_url',
  'banner_alert',
  'advance_booking_fee_label',
  'field_rules',
]
const BOOL_KEYS: (keyof TurfSettings)[] = [
  'bkash_enabled',
  'bkash_personal_enabled',
  'cash_on_arrival_enabled',
  'combo_offers_enabled',
]
// Slot length and the 90-day booking window are fixed in code (utils/slotGenerator.ts), not settings.
const INT_KEYS: (keyof TurfSettings)[] = []

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(['superadmin', 'admin'])
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const body = await request.json()

    const update: Record<string, unknown> = { id: 1, updated_at: new Date().toISOString() }
    for (const key of STRING_KEYS) if (body[key] !== undefined) update[key] = String(body[key] ?? '').trim()
    for (const key of BOOL_KEYS) if (body[key] !== undefined) update[key] = !!body[key]
    for (const key of INT_KEYS) {
      if (body[key] !== undefined && body[key] !== '') {
        const n = Math.round(Number(body[key]))
        if (!Number.isFinite(n) || n < 1) {
          return NextResponse.json({ error: `${key.replace(/_/g, ' ')} must be a positive number.` }, { status: 400 })
        }
        update[key] = n
      }
    }

    const { data, error } = await supabase.from('settings').upsert(update).select().single()
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
    return NextResponse.json({ ...defaultSettings, ...data })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
