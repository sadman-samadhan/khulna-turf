'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  CalendarCheck,
  CalendarPlus,
  ClipboardList,
  Layers,
  PartyPopper,
  RefreshCw,
  Wallet,
} from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminAuth } from '@/components/admin/AdminAuthProvider'
import { useAdminData } from '@/components/admin/api'
import {
  BkashReference,
  BookingActions,
  BookingDetailsModal,
  StatusBadge,
  SourceBadge,
  advanceOf,
  bookingCollected,
  bookingDue,
  needsVerification,
} from '@/components/admin/bookings'
import { Alert, EmptyState, PageBody, SectionCard, SkeletonRows, StatCard } from '@/components/admin/ui'
import { formatDateStr, relativeDay, shortRef } from '@/components/admin/format'
import { Booking, Field } from '@/types/turf'
import { formatSlotTime, formatTaka, timeToMinutes, venueNow } from '@/utils/time'

function greeting(minutes: number) {
  if (minutes < 12 * 60) return 'Good morning'
  if (minutes < 17 * 60) return 'Good afternoon'
  return 'Good evening'
}

export default function AdminDashboardPage() {
  const { adminUser } = useAdminAuth()
  const fieldsQuery = useAdminData<Field[]>('/api/fields?all=true')
  const bookingsQuery = useAdminData<Booking[]>('/api/bookings')
  const [detailsId, setDetailsId] = useState<string | null>(null)

  const fields = useMemo(() => fieldsQuery.data ?? [], [fieldsQuery.data])
  const bookings = useMemo(() => bookingsQuery.data ?? [], [bookingsQuery.data])
  const loading = bookingsQuery.loading && !bookingsQuery.data
  const now = venueNow()
  const today = now.date
  const monthPrefix = today.slice(0, 7)

  const updateBooking = (updated: Booking) => {
    bookingsQuery.setData((prev) => (prev ? prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)) : prev))
  }

  const stats = useMemo(() => {
    const active = bookings.filter((b) => b.status !== 'cancelled')
    const todays = active
      .filter((b) => b.booking_date === today)
      .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
    const verification = bookings.filter(needsVerification)
    const dueToday = todays.filter((b) => !needsVerification(b) && bookingDue(b) > 0)
    const collectedThisMonth = active
      .filter((b) => b.booking_date.startsWith(monthPrefix))
      .reduce((sum, b) => sum + bookingCollected(b), 0)
    const outstanding = active.filter((b) => !needsVerification(b)).reduce((sum, b) => sum + bookingDue(b), 0)
    return {
      todays,
      verification,
      dueToday,
      dueTodayTotal: dueToday.reduce((sum, b) => sum + bookingDue(b), 0),
      collectedThisMonth,
      outstanding,
      upcomingToday: todays.filter((b) => timeToMinutes(b.start_time) > now.minutes).length,
    }
  }, [bookings, today, monthPrefix, now.minutes])

  const detailsBooking = bookings.find((b) => b.id === detailsId) || null
  const activeArenas = fields.filter((f) => f.status === 'active').length
  const attentionCount = stats.verification.length + stats.dueToday.length

  return (
    <div>
      <AdminHeader
        title={`${greeting(now.minutes)}${adminUser?.name ? `, ${adminUser.name.split(' ')[0]}` : ''}`}
        subtitle={`${formatDateStr(today)} · Here's what's happening at the turf today.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                bookingsQuery.reload()
                fieldsQuery.reload()
              }}
              className="btn-secondary"
              disabled={bookingsQuery.loading}
            >
              <RefreshCw className={`h-4 w-4 ${bookingsQuery.loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link href="/admin/bookings/new" className="btn-primary">
              <CalendarPlus className="h-4 w-4" />
              New booking
            </Link>
          </>
        }
      />

      <PageBody>
        {bookingsQuery.error && (
          <Alert tone="error" title="Could not load bookings">
            {bookingsQuery.error}
          </Alert>
        )}

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard
            label="Today's sessions"
            value={stats.todays.length}
            hint={`${stats.upcomingToday} still to play`}
            icon={CalendarCheck}
            tone="green"
            loading={loading}
            className="animate-fade-up"
          />
          <StatCard
            label="Needs verification"
            value={stats.verification.length}
            hint="bKash Send Money payments"
            icon={BadgeCheck}
            tone={stats.verification.length > 0 ? 'amber' : 'slate'}
            loading={loading}
            className="animate-fade-up [animation-delay:60ms]"
          />
          <StatCard
            label="Collected this month"
            value={formatTaka(stats.collectedThisMonth)}
            hint="Advance + matchday payments"
            icon={Wallet}
            tone="sky"
            loading={loading}
            className="animate-fade-up [animation-delay:120ms]"
          />
          <StatCard
            label="Outstanding dues"
            value={formatTaka(stats.outstanding)}
            hint={`${formatTaka(stats.dueTodayTotal)} due today`}
            icon={Banknote}
            tone="amber"
            loading={loading}
            className="animate-fade-up [animation-delay:180ms]"
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          {/* Needs attention */}
          <SectionCard
            className="xl:col-span-2"
            title={
              <span className="flex items-center gap-2">
                Needs attention
                {attentionCount > 0 && <span className="badge-amber">{attentionCount}</span>}
              </span>
            }
            description="Payments to verify and dues to collect today"
            icon={AlertTriangle}
            bodyClassName=""
          >
            {loading ? (
              <SkeletonRows rows={3} cols={3} />
            ) : attentionCount === 0 ? (
              <EmptyState icon={PartyPopper} title="All caught up" description="No payments waiting for verification and no dues for today's sessions." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {stats.verification.map((b) => (
                  <li key={b.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-start sm:justify-between sm:px-6">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge-amber">Verify bKash</span>
                        <button type="button" onClick={() => setDetailsId(b.id)} className="font-semibold text-slate-900 hover:text-pitch-700">
                          {b.customer_name}
                        </button>
                        <span className="text-sm text-slate-500">{b.customer_phone}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {b.field?.name || 'Arena'} · {relativeDay(b.booking_date, today)} at {formatSlotTime(b.start_time)} ·{' '}
                        <span className="font-semibold text-slate-900">{formatTaka(advanceOf(b))}</span> advance
                      </p>
                      <div className="mt-1.5 inline-block">
                        <BkashReference booking={b} compact />
                      </div>
                    </div>
                    <BookingActions booking={b} onUpdated={updateBooking} />
                  </li>
                ))}
                {stats.dueToday.map((b) => (
                  <li key={b.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge-slate">Due today</span>
                        <button type="button" onClick={() => setDetailsId(b.id)} className="font-semibold text-slate-900 hover:text-pitch-700">
                          {b.customer_name}
                        </button>
                        <span className="text-sm text-slate-500">{b.customer_phone}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {b.field?.name || 'Arena'} · {formatSlotTime(b.start_time)} – {formatSlotTime(b.end_time)} ·{' '}
                        <span className="font-semibold text-amber-700">{formatTaka(bookingDue(b))} due</span>
                      </p>
                    </div>
                    <BookingActions booking={b} onUpdated={updateBooking} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {/* Today's schedule */}
          <SectionCard
            title="Today's schedule"
            description={`${stats.todays.length} session${stats.todays.length === 1 ? '' : 's'} booked`}
            icon={CalendarCheck}
            bodyClassName=""
            actions={
              <Link href="/admin/slots" className="btn-ghost btn-sm">
                Slots <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {loading ? (
              <SkeletonRows rows={4} cols={2} />
            ) : stats.todays.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No sessions today" description="Bookings for today will appear here." />
            ) : (
              <ol className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
                {stats.todays.map((b) => {
                  const past = timeToMinutes(b.end_time, true) <= now.minutes
                  return (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => setDetailsId(b.id)}
                        className={`flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-slate-50 ${past ? 'opacity-60' : ''}`}
                      >
                        <div className="w-16 flex-shrink-0">
                          <p className="text-sm font-semibold text-slate-900">{formatSlotTime(b.start_time)}</p>
                          <p className="text-[11px] text-slate-400">{formatSlotTime(b.end_time)}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900">{b.customer_name}</p>
                          <p className="truncate text-xs text-slate-500">{b.field?.name || 'Arena'}</p>
                        </div>
                        <StatusBadge status={b.status} />
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
          </SectionCard>
        </div>

        {/* Recent bookings */}
        <SectionCard
          title="Recent bookings"
          description="Latest reservations from the website, counter and phone"
          icon={ClipboardList}
          bodyClassName=""
          actions={
            <Link href="/admin/bookings" className="btn-ghost btn-sm">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {loading ? (
            <SkeletonRows rows={5} cols={5} />
          ) : bookings.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No bookings yet"
              description="Bookings made on the website or at the counter will show up here."
              action={
                <Link href="/admin/bookings/new" className="btn-primary btn-sm">
                  <CalendarPlus className="h-4 w-4" /> Create a booking
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base min-w-[720px]">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Arena</th>
                    <th>Session</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th className="text-right">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.slice(0, 8).map((b) => (
                    <tr key={b.id} className="cursor-pointer" onClick={() => setDetailsId(b.id)}>
                      <td>
                        <p className="font-medium text-slate-900">{b.customer_name}</p>
                        <p className="text-xs text-slate-500">
                          {shortRef(b.id)} · {b.customer_phone}
                        </p>
                      </td>
                      <td className="text-slate-700">{b.field?.name || '—'}</td>
                      <td>
                        <p className="text-slate-900">{relativeDay(b.booking_date, today)}</p>
                        <p className="text-xs text-slate-500">
                          {formatSlotTime(b.start_time)} – {formatSlotTime(b.end_time)}
                        </p>
                      </td>
                      <td>
                        <p className="font-semibold text-slate-900">{formatTaka(b.total_price)}</p>
                        {bookingDue(b) > 0 && !needsVerification(b) && <p className="text-xs text-amber-700">{formatTaka(bookingDue(b))} due</p>}
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={b.status} />
                          {needsVerification(b) && <span className="badge-amber">Verify payment</span>}
                        </div>
                      </td>
                      <td className="text-right">
                        <SourceBadge source={b.source} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        {/* Arenas */}
        <SectionCard
          title="Arenas"
          description={`${activeArenas} of ${fields.length} accepting bookings`}
          icon={Layers}
          actions={
            <Link href="/admin/fields" className="btn-ghost btn-sm">
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {fieldsQuery.loading && !fieldsQuery.data ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="skeleton h-24" />
              <div className="skeleton h-24" />
              <div className="skeleton h-24" />
            </div>
          ) : fields.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No arenas yet"
              description="Add your first arena to start taking bookings."
              action={
                <Link href="/admin/fields/new" className="btn-primary btn-sm">
                  Add arena
                </Link>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fields.map((f) => (
                <Link
                  key={f.id}
                  href={`/admin/fields/${f.id}`}
                  className="group rounded-xl border border-slate-200 p-4 transition hover:border-pitch-200 hover:bg-pitch-50/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 group-hover:text-pitch-800">{f.name}</p>
                      <p className="text-xs capitalize text-slate-500">{f.sport_type}</p>
                    </div>
                    <span className={f.status === 'active' ? 'badge-green' : f.status === 'maintenance' ? 'badge-amber' : 'badge-slate'}>
                      {f.status}
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">
                    From <span className="font-semibold text-slate-900">{formatTaka(f.off_peak_price || f.hourly_rate)}</span> per slot
                  </p>
                </Link>
              ))}
            </div>
          )}
        </SectionCard>
      </PageBody>

      <BookingDetailsModal booking={detailsBooking} onClose={() => setDetailsId(null)} onUpdated={updateBooking} />
    </div>
  )
}
