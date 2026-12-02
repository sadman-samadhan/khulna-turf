import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { ensureSlotHorizon, expireStaleHolds } from '@/utils/bookingEngine'
import { BOOKING_WINDOW_DAYS } from '@/utils/slotGenerator'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Daily maintenance job (scheduled in vercel.json), fully automatic:
 *  - keeps slot rows written for the 90-day booking window for every arena
 *  - releases slots held by abandoned bKash checkouts
 *
 * Authorised only by `Authorization: Bearer $CRON_SECRET` (sent automatically by Vercel Cron).
 * The same upkeep also runs in the background after slot lookups, so it works without cron too.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 })
  }

  try {
    const supabase = createAdminClient()
    const expired = await expireStaleHolds(supabase, true)
    const generated = await ensureSlotHorizon(supabase, BOOKING_WINDOW_DAYS, { force: true })

    return NextResponse.json({
      success: true,
      horizonDays: BOOKING_WINDOW_DAYS,
      expiredHolds: expired,
      slotsWritten: generated.reduce((sum, g) => sum + g.written, 0),
    })
  } catch (error) {
    console.error('Slot cron failed:', error)
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
