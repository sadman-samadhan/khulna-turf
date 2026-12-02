import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/auth'
import { errorMessage } from '@/utils/errors'

export const dynamic = 'force-dynamic'

// GET /api/reports[?from=YYYY-MM-DD&to=YYYY-MM-DD] → revenue & usage analytics (admin only)
export async function GET(request: NextRequest) {
  const auth = await requireAdmin()
  if ('response' in auth) return auth.response

  try {
    const supabase = createAdminClient()
    const { searchParams } = new URL(request.url)
    const from = searchParams.get('from')
    const to = searchParams.get('to')

    let bookingsQuery = supabase
      .from('bookings')
      .select('id, field_id, status, total_price, advance_fee, advance_paid, remaining_amount, remaining_payment_status, payment_status, discount_amount, coupon_code, source, start_time, booking_date')
    if (from) bookingsQuery = bookingsQuery.gte('booking_date', from)
    if (to) bookingsQuery = bookingsQuery.lte('booking_date', to)

    const [{ data: bookings, error }, { data: fields }, { data: customers }, { data: coupons }] = await Promise.all([
      bookingsQuery,
      supabase.from('fields').select('id, name, sport_type'),
      supabase.from('customers').select('id, name, phone, total_bookings, total_spent, last_booking_date').order('total_spent', { ascending: false }).limit(5),
      supabase.from('coupons').select('*'),
    ])
    if (error) return NextResponse.json({ error: errorMessage(error) }, { status: 500 })

    const all = bookings || []
    const active = all.filter((b) => b.status !== 'cancelled')

    let totalGrossRevenue = 0
    let advanceCollected = 0
    let remainingCollected = 0
    let remainingPending = 0
    let totalDiscounts = 0

    for (const b of active) {
      const total = Number(b.total_price || 0)
      const adv = Number(b.advance_fee || 0)
      const rem = Number(b.remaining_amount || 0)
      totalGrossRevenue += total
      totalDiscounts += Number(b.discount_amount || 0)
      if (b.advance_paid) advanceCollected += adv
      if (b.remaining_payment_status === 'Paid') remainingCollected += rem
      else remainingPending += rem + (b.advance_paid ? 0 : adv)
    }

    const revenueByField = (fields || []).map((f) => {
      const fb = active.filter((b) => b.field_id === f.id)
      return {
        id: f.id,
        name: f.name,
        sport_type: f.sport_type,
        bookingCount: fb.length,
        revenue: fb.reduce((sum, b) => sum + Number(b.total_price || 0), 0),
      }
    })

    const hourDistribution: Record<string, number> = {}
    for (const b of active) {
      if (b.start_time) {
        const h = String(b.start_time).slice(0, 2)
        hourDistribution[h] = (hourDistribution[h] || 0) + 1
      }
    }

    const sourceBreakdown = { online: 0, counter: 0, phone: 0 }
    for (const b of active) {
      if (b.source === 'admin') sourceBreakdown.counter++
      else if (b.source === 'phone') sourceBreakdown.phone++
      else sourceBreakdown.online++
    }

    return NextResponse.json({
      totalGrossRevenue,
      advanceCollected,
      remainingCollected,
      remainingPending,
      totalDiscounts,
      collectedTotal: advanceCollected + remainingCollected,
      totalBookingsCount: active.length,
      cancelledCount: all.length - active.length,
      revenueByField,
      hourDistribution,
      sourceBreakdown,
      topCustomers: customers || [],
      coupons: coupons || [],
    })
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 })
  }
}
