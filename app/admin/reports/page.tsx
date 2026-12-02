'use client'

import { useMemo, useState } from 'react'
import { Award, BarChart3, Ban, CalendarRange, Clock, Globe, Layers, Percent, Phone, Store, Tag, TrendingUp, Wallet } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminData } from '@/components/admin/api'
import { Alert, EmptyState, PageBody, SectionCard, Segmented, SkeletonCards, StatCard } from '@/components/admin/ui'
import { formatDateStr } from '@/components/admin/format'
import { Coupon } from '@/types/turf'
import { addDaysToDateStr, formatSlotTime, formatTaka, venueNow } from '@/utils/time'

interface ReportData {
  totalGrossRevenue: number
  advanceCollected: number
  remainingCollected: number
  remainingPending: number
  totalDiscounts: number
  collectedTotal: number
  totalBookingsCount: number
  cancelledCount: number
  revenueByField: { id: string; name: string; sport_type: string; bookingCount: number; revenue: number }[]
  hourDistribution: Record<string, number>
  sourceBreakdown: { online: number; counter: number; phone: number }
  topCustomers: { id: string; name: string; phone: string; total_bookings: number; total_spent: number; last_booking_date?: string | null }[]
  coupons: Coupon[]
}

type Preset = 'month' | '30d' | 'all' | 'custom'

// Validated categorical trio (pitch-700 / pitch-400 / amber-600) — always shown with value labels
const SPLIT_COLORS = { advance: '#126d43', remaining: '#45c682', pending: '#d97706' }

function monthRange(today: string) {
  const [y, m] = today.split('-').map(Number)
  const first = `${y}-${String(m).padStart(2, '0')}-01`
  const nextFirst = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return { from: first, to: addDaysToDateStr(nextFirst, -1) }
}

export default function AdminReportsPage() {
  const today = venueNow().date
  const [preset, setPreset] = useState<Preset>('month')
  const [custom, setCustom] = useState(() => monthRange(venueNow().date))

  const range = useMemo(() => {
    if (preset === 'month') return monthRange(today)
    if (preset === '30d') return { from: addDaysToDateStr(today, -29), to: today }
    if (preset === 'custom') return custom
    return null
  }, [preset, today, custom])

  const url = range && range.from && range.to ? `/api/reports?from=${range.from}&to=${range.to}` : '/api/reports'
  const reportQuery = useAdminData<ReportData>(preset === 'custom' && custom.from > custom.to ? null : url)
  const data = reportQuery.data
  const loading = reportQuery.loading && !data

  const rangeLabel = range ? `${formatDateStr(range.from, { weekday: false })} – ${formatDateStr(range.to, { weekday: false })}` : 'All time'

  return (
    <div>
      <AdminHeader title="Reports" subtitle="Revenue, collections and usage. Cancelled bookings are excluded from all figures." />

      <PageBody>
        {/* Range filter */}
        <div className="card flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <CalendarRange className="h-5 w-5 text-pitch-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">{rangeLabel}</p>
              <p className="text-xs text-slate-500">By session date</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Segmented<Preset>
              value={preset}
              onChange={setPreset}
              options={[
                { value: 'month', label: 'This month' },
                { value: '30d', label: 'Last 30 days' },
                { value: 'all', label: 'All time' },
                { value: 'custom', label: 'Custom' },
              ]}
            />
            {preset === 'custom' && (
              <div className="flex animate-fade-in items-center gap-2">
                <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="input w-auto py-2" aria-label="From" />
                <span className="text-slate-400">–</span>
                <input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="input w-auto py-2" aria-label="To" />
              </div>
            )}
          </div>
        </div>

        {preset === 'custom' && custom.from > custom.to && <Alert tone="warning">The start date must be before the end date.</Alert>}
        {reportQuery.error && <Alert tone="error">{reportQuery.error}</Alert>}

        {loading ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <SkeletonCards count={4} className="h-32" />
          </div>
        ) : !data ? null : (
          <div className={`space-y-6 transition-opacity ${reportQuery.loading ? 'opacity-60' : ''}`}>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard label="Booked revenue" value={formatTaka(data.totalGrossRevenue)} hint={`${data.totalBookingsCount} bookings`} icon={TrendingUp} />
              <StatCard
                label="Collected"
                value={formatTaka(data.collectedTotal)}
                hint={data.totalGrossRevenue ? `${Math.round((data.collectedTotal / data.totalGrossRevenue) * 100)}% of booked revenue` : '—'}
                icon={Wallet}
                tone="sky"
              />
              <StatCard label="Still to collect" value={formatTaka(data.remainingPending)} hint="Advances + matchday dues" icon={Clock} tone="amber" />
              <StatCard
                label="Discounts given"
                value={formatTaka(data.totalDiscounts)}
                hint={
                  <span className="inline-flex items-center gap-1">
                    <Ban className="h-3 w-3" /> {data.cancelledCount} cancelled
                  </span>
                }
                icon={Percent}
                tone="violet"
              />
            </div>

            {/* Collection split */}
            <SectionCard title="Where the money is" description="Booked revenue split by collection state" icon={Wallet}>
              <CollectionSplit data={data} />
            </SectionCard>

            <div className="grid gap-6 xl:grid-cols-2">
              <SectionCard title="Revenue by arena" icon={Layers}>
                <ArenaBars rows={data.revenueByField} />
              </SectionCard>
              <SectionCard title="Booking sources" icon={Globe}>
                <SourceBars breakdown={data.sourceBreakdown} />
              </SectionCard>
            </div>

            <SectionCard title="Busiest start times" description="Number of bookings by hour of the day" icon={BarChart3}>
              <HourChart distribution={data.hourDistribution} />
            </SectionCard>

            <div className="grid gap-6 xl:grid-cols-2">
              <SectionCard title="Top customers" description="All time, by total spend" icon={Award} bodyClassName="">
                {data.topCustomers.length === 0 ? (
                  <EmptyState icon={Award} title="No customers yet" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="table-base min-w-[440px]">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Customer</th>
                          <th>Bookings</th>
                          <th className="text-right">Spent</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.topCustomers.map((c, i) => (
                          <tr key={c.id}>
                            <td className="text-slate-400">{i + 1}</td>
                            <td>
                              <p className="font-medium text-slate-900">{c.name}</p>
                              <p className="text-xs text-slate-500">{c.phone}</p>
                            </td>
                            <td className="text-slate-700">{c.total_bookings}</td>
                            <td className="text-right font-semibold text-slate-900">{formatTaka(c.total_spent)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>

              <SectionCard title="Coupon usage" description="All time" icon={Tag} bodyClassName="">
                {data.coupons.length === 0 ? (
                  <EmptyState icon={Tag} title="No coupons yet" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="table-base min-w-[440px]">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Discount</th>
                          <th>Used</th>
                          <th className="text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...data.coupons]
                          .sort((a, b) => (b.used_count || 0) - (a.used_count || 0))
                          .map((c) => (
                            <tr key={c.id}>
                              <td className="font-mono font-semibold text-slate-900">{c.code}</td>
                              <td className="text-slate-700">{c.discount_type === 'percentage' ? `${c.discount_value}%` : formatTaka(c.discount_value)}</td>
                              <td className="text-slate-700">
                                {c.used_count || 0}
                                {c.usage_limit ? <span className="text-slate-400"> / {c.usage_limit}</span> : null}
                              </td>
                              <td className="text-right">
                                <span className={c.is_active ? 'badge-green' : 'badge-slate'}>{c.is_active ? 'Active' : 'Paused'}</span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </div>
          </div>
        )}
      </PageBody>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function CollectionSplit({ data }: { data: ReportData }) {
  const parts = [
    { key: 'advance', label: 'Advances collected', value: data.advanceCollected, color: SPLIT_COLORS.advance },
    { key: 'remaining', label: 'Matchday payments collected', value: data.remainingCollected, color: SPLIT_COLORS.remaining },
    { key: 'pending', label: 'Still to collect', value: data.remainingPending, color: SPLIT_COLORS.pending },
  ]
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (total === 0) return <p className="text-sm text-slate-500">No payments in this period.</p>
  return (
    <div>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Collection split">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <div
              key={p.key}
              className="h-full transition-all first:rounded-l-full last:rounded-r-full hover:opacity-80"
              style={{ width: `${(p.value / total) * 100}%`, backgroundColor: p.color }}
              title={`${p.label}: ${formatTaka(p.value)} (${Math.round((p.value / total) * 100)}%)`}
            />
          ))}
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {parts.map((p) => (
          <div key={p.key} className="flex items-start gap-2.5">
            <span className="mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
            <div>
              <dt className="text-sm text-slate-500">{p.label}</dt>
              <dd className="font-display text-lg font-bold text-slate-900">
                {formatTaka(p.value)} <span className="text-xs font-medium text-slate-400">{Math.round((p.value / total) * 100)}%</span>
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </div>
  )
}

function ArenaBars({ rows }: { rows: ReportData['revenueByField'] }) {
  const sorted = [...rows].sort((a, b) => b.revenue - a.revenue)
  const max = Math.max(...sorted.map((r) => r.revenue), 1)
  if (sorted.length === 0) return <p className="text-sm text-slate-500">No arenas.</p>
  return (
    <ul className="space-y-4">
      {sorted.map((r) => (
        <li key={r.id} className="group" title={`${r.name}: ${formatTaka(r.revenue)} from ${r.bookingCount} bookings`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-slate-800">{r.name}</span>
            <span className="flex-shrink-0 text-slate-500">
              <span className="font-semibold text-slate-900">{formatTaka(r.revenue)}</span> · {r.bookingCount} bookings
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-pitch-600 transition-all group-hover:bg-pitch-700" style={{ width: `${Math.max((r.revenue / max) * 100, r.revenue > 0 ? 2 : 0)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function SourceBars({ breakdown }: { breakdown: ReportData['sourceBreakdown'] }) {
  const rows = [
    { key: 'online', label: 'Website', icon: Globe, value: breakdown.online },
    { key: 'counter', label: 'Counter walk-in', icon: Store, value: breakdown.counter },
    { key: 'phone', label: 'Phone', icon: Phone, value: breakdown.phone },
  ]
  const total = rows.reduce((s, r) => s + r.value, 0)
  if (total === 0) return <p className="text-sm text-slate-500">No bookings in this period.</p>
  return (
    <ul className="space-y-4">
      {rows.map(({ key, label, icon: Icon, value }) => {
        const pct = Math.round((value / total) * 100)
        return (
          <li key={key} className="group" title={`${label}: ${value} bookings (${pct}%)`}>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 font-medium text-slate-800">
                <Icon className="h-4 w-4 text-slate-400" /> {label}
              </span>
              <span className="text-slate-500">
                <span className="font-semibold text-slate-900">{value}</span> · {pct}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-pitch-600 transition-all group-hover:bg-pitch-700" style={{ width: `${Math.max(pct, value > 0 ? 2 : 0)}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function HourChart({ distribution }: { distribution: Record<string, number> }) {
  const hours = Array.from({ length: 24 }, (_, h) => ({ h, count: distribution[String(h).padStart(2, '0')] || 0 }))
  const max = Math.max(...hours.map((x) => x.count), 0)
  if (max === 0) return <p className="text-sm text-slate-500">No bookings in this period.</p>
  const peak = hours.reduce((a, b) => (b.count > a.count ? b : a))
  return (
    <div>
      <p className="mb-4 text-sm text-slate-600">
        Busiest: <span className="font-semibold text-slate-900">{formatSlotTime(`${String(peak.h).padStart(2, '0')}:00`)}</span> with {peak.count} bookings
      </p>
      <div className="overflow-x-auto">
        <div className="flex h-44 min-w-[560px] items-end gap-[2px] border-b border-slate-200">
          {hours.map(({ h, count }) => (
            <div key={h} className="group relative flex h-full flex-1 items-end justify-center">
              <div
                className={`w-full max-w-[22px] rounded-t transition-colors ${count === peak.count ? 'bg-pitch-700' : 'bg-pitch-500/80 group-hover:bg-pitch-600'}`}
                style={{ height: `${(count / max) * 100}%`, minHeight: count > 0 ? 4 : 0 }}
              />
              <span className="pointer-events-none absolute -top-7 z-10 hidden whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow group-hover:block">
                {formatSlotTime(`${String(h).padStart(2, '0')}:00`)} · {count}
              </span>
            </div>
          ))}
        </div>
        <div className="flex min-w-[560px] gap-[2px] pt-1.5">
          {hours.map(({ h }) => (
            <span key={h} className="flex-1 text-center text-[10px] text-slate-400">
              {h % 3 === 0 ? formatSlotTime(`${String(h).padStart(2, '0')}:00`).replace(':00', '') : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
