'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { BadgeCheck, CalendarPlus, ClipboardList, Eye, FilterX, RefreshCw, Search, Tag } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminData } from '@/components/admin/api'
import {
  BkashReference,
  BookingActions,
  BookingDetailsModal,
  PaymentBadge,
  SourceBadge,
  StatusBadge,
  bookingDue,
  bkashReference,
  needsVerification,
  paymentMethodLabel,
} from '@/components/admin/bookings'
import { Alert, EmptyState, PageBody, Segmented, SkeletonRows } from '@/components/admin/ui'
import { formatTimestamp, relativeDay, shortRef } from '@/components/admin/format'
import { Booking, Field } from '@/types/turf'
import { formatSlotTime, formatTaka, timeToMinutes, venueNow } from '@/utils/time'

type DateFilter = 'today' | 'upcoming' | 'past' | 'all'

const PAGE_SIZE = 50

export default function AdminBookingsPage() {
  const bookingsQuery = useAdminData<Booking[]>('/api/bookings')
  const fieldsQuery = useAdminData<Field[]>('/api/fields?all=true')
  const bookings = useMemo(() => bookingsQuery.data ?? [], [bookingsQuery.data])
  const fields = fieldsQuery.data ?? []

  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState<DateFilter>('upcoming')
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [dueFilter, setDueFilter] = useState('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [fieldFilter, setFieldFilter] = useState('all')
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [detailsId, setDetailsId] = useState<string | null>(null)

  const today = venueNow().date

  const updateBooking = (updated: Booking) => {
    bookingsQuery.setData((prev) => (prev ? prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)) : prev))
  }

  const dateCounts = useMemo(
    () => ({
      today: bookings.filter((b) => b.booking_date === today).length,
      upcoming: bookings.filter((b) => b.booking_date >= today).length,
      past: bookings.filter((b) => b.booking_date < today).length,
      all: bookings.length,
    }),
    [bookings, today]
  )
  const verificationCount = useMemo(() => bookings.filter(needsVerification).length, [bookings])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = bookings.filter((b) => {
      if (dateFilter === 'today' && b.booking_date !== today) return false
      if (dateFilter === 'upcoming' && b.booking_date < today) return false
      if (dateFilter === 'past' && b.booking_date >= today) return false
      if (statusFilter !== 'all' && b.status !== statusFilter) return false
      if (paymentFilter !== 'all' && b.payment_status !== paymentFilter) return false
      if (sourceFilter !== 'all' && (b.source || 'online') !== sourceFilter) return false
      if (fieldFilter !== 'all' && b.field_id !== fieldFilter) return false
      if (dueFilter !== 'all') {
        const due = bookingDue(b)
        if (dueFilter === 'due' && due <= 0) return false
        if (dueFilter === 'cleared' && (due > 0 || b.status === 'cancelled')) return false
      }
      if (q) {
        const { trx, sender } = bkashReference(b)
        const haystack = [b.customer_name, b.customer_phone, b.customer_email, b.id, b.coupon_code, trx, sender, b.field?.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })

    const key = (b: Booking) => `${b.booking_date} ${String(timeToMinutes(b.start_time)).padStart(4, '0')}`
    if (dateFilter === 'today' || dateFilter === 'upcoming') list.sort((a, b) => key(a).localeCompare(key(b)))
    else if (dateFilter === 'past') list.sort((a, b) => key(b).localeCompare(key(a)))
    return list
  }, [bookings, search, dateFilter, statusFilter, paymentFilter, sourceFilter, fieldFilter, dueFilter, today])

  const filtersActive =
    !!search || statusFilter !== 'all' || paymentFilter !== 'all' || dueFilter !== 'all' || sourceFilter !== 'all' || fieldFilter !== 'all'

  const resetFilters = () => {
    setSearch('')
    setStatusFilter('all')
    setPaymentFilter('all')
    setDueFilter('all')
    setSourceFilter('all')
    setFieldFilter('all')
    setVisible(PAGE_SIZE)
  }

  const detailsBooking = bookings.find((b) => b.id === detailsId) || null
  const loading = bookingsQuery.loading && !bookingsQuery.data
  const shown = filtered.slice(0, visible)

  return (
    <div>
      <AdminHeader
        title="Bookings"
        subtitle="Verify bKash payments, collect matchday dues and keep the schedule tidy."
        actions={
          <>
            <button type="button" onClick={bookingsQuery.reload} className="btn-secondary" disabled={bookingsQuery.loading}>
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

        {verificationCount > 0 && paymentFilter !== 'Pending Verification' && (
          <button
            type="button"
            onClick={() => {
              setPaymentFilter('Pending Verification')
              setDateFilter('all')
              setVisible(PAGE_SIZE)
            }}
            className="flex w-full animate-fade-in items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left transition hover:bg-amber-100/70"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-amber-600 ring-1 ring-amber-200">
                <BadgeCheck className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-amber-900">
                  {verificationCount} bKash payment{verificationCount === 1 ? '' : 's'} waiting for verification
                </span>
                <span className="block text-xs text-amber-800">Match the TrxID and sender number in your bKash app, then verify or reject.</span>
              </span>
            </span>
            <span className="btn-secondary btn-sm">Review</span>
          </button>
        )}

        {/* Filters */}
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Segmented<DateFilter>
              value={dateFilter}
              onChange={(v) => {
                setDateFilter(v)
                setVisible(PAGE_SIZE)
              }}
              options={[
                { value: 'today', label: 'Today', count: dateCounts.today },
                { value: 'upcoming', label: 'Upcoming', count: dateCounts.upcoming },
                { value: 'past', label: 'Past', count: dateCounts.past },
                { value: 'all', label: 'All', count: dateCounts.all },
              ]}
            />
            <div className="relative w-full lg:w-80">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setVisible(PAGE_SIZE)
                }}
                placeholder="Name, phone, TrxID, coupon or ref…"
                className="input pl-10"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input" aria-label="Booking status">
              <option value="all">Any status</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No-show</option>
            </select>
            <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className="input" aria-label="Payment status">
              <option value="all">Any payment</option>
              <option value="Pending Verification">Awaiting verification</option>
              <option value="Paid">Advance paid</option>
              <option value="Pending">Payment pending</option>
              <option value="Failed">Failed</option>
              <option value="Refunded">Refunded</option>
            </select>
            <select value={dueFilter} onChange={(e) => setDueFilter(e.target.value)} className="input" aria-label="Dues">
              <option value="all">Any balance</option>
              <option value="due">Balance due</option>
              <option value="cleared">Fully paid</option>
            </select>
            <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="input" aria-label="Source">
              <option value="all">Any source</option>
              <option value="online">Online</option>
              <option value="admin">Counter</option>
              <option value="phone">Phone</option>
            </select>
            <select value={fieldFilter} onChange={(e) => setFieldFilter(e.target.value)} className="input" aria-label="Arena">
              <option value="all">All arenas</option>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={resetFilters} disabled={!filtersActive} className="btn-ghost justify-center">
              <FilterX className="h-4 w-4" />
              Clear filters
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 text-sm text-slate-500">
            <span>
              {loading ? 'Loading…' : `${filtered.length} booking${filtered.length === 1 ? '' : 's'}`}
            </span>
          </div>
          {loading ? (
            <SkeletonRows rows={6} cols={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={bookings.length === 0 ? 'No bookings yet' : 'No bookings match these filters'}
              description={bookings.length === 0 ? 'Website, counter and phone bookings will all appear here.' : 'Try another date range or clear the filters.'}
              action={
                filtersActive || dateFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      resetFilters()
                      setDateFilter('all')
                    }}
                    className="btn-secondary btn-sm"
                  >
                    <FilterX className="h-4 w-4" /> Show all bookings
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="table-base min-w-[1080px]">
                  <thead>
                    <tr>
                      <th>Booking</th>
                      <th>Customer</th>
                      <th>Session</th>
                      <th>Amount</th>
                      <th>Payment</th>
                      <th>Balance</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((b) => {
                      const due = bookingDue(b)
                      const discount = Number(b.discount_amount || 0)
                      return (
                        <tr key={b.id} className={b.status === 'cancelled' ? 'opacity-70' : ''}>
                          <td>
                            <button type="button" onClick={() => setDetailsId(b.id)} className="font-mono text-xs font-semibold text-slate-900 hover:text-pitch-700">
                              {shortRef(b.id)}
                            </button>
                            <div className="mt-1">
                              <SourceBadge source={b.source} />
                            </div>
                            <p className="mt-1 text-[11px] text-slate-400">{formatTimestamp(b.created_at)}</p>
                          </td>
                          <td>
                            <p className="font-medium text-slate-900">{b.customer_name}</p>
                            <a href={`tel:${b.customer_phone}`} className="text-xs text-slate-500 hover:text-pitch-700">
                              {b.customer_phone}
                            </a>
                          </td>
                          <td>
                            <p className="font-medium text-slate-900">{b.field?.name || '—'}</p>
                            <p className="text-xs text-slate-600">{relativeDay(b.booking_date, today)}</p>
                            <p className="text-xs text-slate-500">
                              {formatSlotTime(b.start_time)} – {formatSlotTime(b.end_time)}
                            </p>
                          </td>
                          <td>
                            <p className="font-semibold text-slate-900">{formatTaka(b.total_price)}</p>
                            {discount > 0 && (
                              <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-pitch-700">
                                <Tag className="h-3 w-3" />
                                {b.coupon_code || 'Discount'} −{formatTaka(discount)}
                              </p>
                            )}
                          </td>
                          <td>
                            <PaymentBadge booking={b} />
                            <p className="mt-1 text-xs text-slate-500">{paymentMethodLabel(b.payment_method)}</p>
                            <BkashReference booking={b} />
                          </td>
                          <td>
                            {b.status === 'cancelled' ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : due > 0 ? (
                              <>
                                <p className="font-semibold text-amber-700">{formatTaka(due)}</p>
                                <p className="text-xs text-amber-600">{needsVerification(b) ? 'after verification' : 'due at counter'}</p>
                              </>
                            ) : (
                              <span className="badge-green">Paid in full</span>
                            )}
                          </td>
                          <td>
                            <StatusBadge status={b.status} />
                          </td>
                          <td>
                            <div className="flex items-start justify-end gap-1.5">
                              <BookingActions booking={b} onUpdated={updateBooking} />
                              <button type="button" onClick={() => setDetailsId(b.id)} className="btn-ghost btn-sm px-2" title="Details" aria-label="Details">
                                <Eye className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {filtered.length > visible && (
                <div className="border-t border-slate-100 p-4 text-center">
                  <button type="button" onClick={() => setVisible((v) => v + PAGE_SIZE)} className="btn-secondary btn-sm">
                    Show more ({filtered.length - visible} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </PageBody>

      <BookingDetailsModal booking={detailsBooking} onClose={() => setDetailsId(null)} onUpdated={updateBooking} />
    </div>
  )
}
