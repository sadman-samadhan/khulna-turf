'use client'

import { useMemo, useState } from 'react'
import { Check, Download, Mail, Pencil, Phone, Plus, Repeat, Search, Users, Wallet, X } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, PageBody, SkeletonRows, Spinner, StatCard } from '@/components/admin/ui'
import { formatDateStr } from '@/components/admin/format'
import { Customer } from '@/types/turf'
import { formatTaka } from '@/utils/time'

const TAG_STYLES: Record<string, string> = {
  VIP: 'badge-violet',
  Regular: 'badge-green',
  New: 'badge-blue',
  Blacklisted: 'badge-red',
}
const QUICK_TAGS = ['VIP', 'Regular', 'Corporate', 'Blacklisted']
const PAGE_SIZE = 50

export default function AdminCustomersPage() {
  const toast = useToast()
  const customersQuery = useAdminData<Customer[]>('/api/customers')
  const customers = useMemo(() => customersQuery.data ?? [], [customersQuery.data])
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'spent' | 'bookings' | 'recent' | 'name'>('spent')
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [editingNotes, setEditingNotes] = useState<{ id: string; value: string } | null>(null)
  const [addingTag, setAddingTag] = useState<{ id: string; value: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q
      ? customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.phone.includes(q) ||
            (c.email || '').toLowerCase().includes(q) ||
            (c.tags || []).some((t) => t.toLowerCase().includes(q)) ||
            (c.notes || '').toLowerCase().includes(q)
        )
      : [...customers]
    list.sort((a, b) => {
      if (sort === 'bookings') return (b.total_bookings || 0) - (a.total_bookings || 0)
      if (sort === 'recent') return (b.last_booking_date || '').localeCompare(a.last_booking_date || '')
      if (sort === 'name') return a.name.localeCompare(b.name)
      return Number(b.total_spent || 0) - Number(a.total_spent || 0)
    })
    return list
  }, [customers, search, sort])

  const stats = useMemo(
    () => ({
      total: customers.length,
      repeat: customers.filter((c) => (c.total_bookings || 0) > 1).length,
      spent: customers.reduce((sum, c) => sum + Number(c.total_spent || 0), 0),
    }),
    [customers]
  )

  const patch = async (customer: Customer, changes: Partial<Pick<Customer, 'notes' | 'tags'>>, success: string) => {
    setBusy(customer.id)
    try {
      const updated = await adminFetch<Customer>('/api/customers', { method: 'PATCH', body: { id: customer.id, ...changes } })
      customersQuery.setData((prev) => (prev ? prev.map((c) => (c.id === customer.id ? { ...c, ...updated } : c)) : prev))
      toast.success(success)
      return true
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the customer.'))
      return false
    } finally {
      setBusy(null)
    }
  }

  const addTag = async (customer: Customer, tag: string) => {
    const clean = tag.trim()
    if (!clean) return
    const tags = Array.from(new Set([...(customer.tags || []), clean]))
    if (await patch(customer, { tags }, `Tagged ${customer.name} as ${clean}.`)) setAddingTag(null)
  }

  const exportCsv = () => {
    const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
    const header = ['Name', 'Phone', 'Email', 'Total bookings', 'Total spent (BDT)', 'Last booking', 'Tags', 'Notes']
    const rows = filtered.map((c) =>
      [c.name, c.phone, c.email, c.total_bookings || 0, c.total_spent || 0, c.last_booking_date, (c.tags || []).join(', '), c.notes].map(esc).join(',')
    )
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `khulna-turf-customers-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const loading = customersQuery.loading && !customersQuery.data

  return (
    <div>
      <AdminHeader
        title="Customers"
        subtitle="Everyone who has booked — profiles are created automatically from the phone number."
        actions={
          <button type="button" onClick={exportCsv} disabled={filtered.length === 0} className="btn-secondary">
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        }
      />

      <PageBody>
        {customersQuery.error && <Alert tone="error">{customersQuery.error}</Alert>}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard label="Customers" value={stats.total.toLocaleString()} icon={Users} loading={loading} />
          <StatCard
            label="Returning players"
            value={stats.repeat.toLocaleString()}
            hint={stats.total ? `${Math.round((stats.repeat / stats.total) * 100)}% booked more than once` : undefined}
            icon={Repeat}
            tone="violet"
            loading={loading}
          />
          <StatCard label="Lifetime spend" value={formatTaka(stats.spent)} icon={Wallet} tone="sky" loading={loading} />
        </div>

        <div className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative sm:w-80">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setVisible(PAGE_SIZE)
                }}
                placeholder="Name, phone, email, tag or note…"
                className="input pl-10"
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span className="hidden sm:inline">{filtered.length} shown · sort by</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="input w-auto py-2" aria-label="Sort">
                <option value="spent">Total spent</option>
                <option value="bookings">Bookings</option>
                <option value="recent">Last booking</option>
                <option value="name">Name</option>
              </select>
            </div>
          </div>

          {loading ? (
            <SkeletonRows rows={6} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title={customers.length === 0 ? 'No customers yet' : 'No customers match'}
              description={customers.length === 0 ? 'Customer profiles appear here after their first booking.' : 'Try a different search.'}
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="table-base min-w-[960px]">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Contact</th>
                      <th>Bookings</th>
                      <th>Spent</th>
                      <th>Last booking</th>
                      <th>Tags</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, visible).map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-pitch-100 text-sm font-bold text-pitch-700">
                              {(c.name || '?').charAt(0).toUpperCase()}
                            </span>
                            <span className="font-medium text-slate-900">{c.name}</span>
                          </div>
                        </td>
                        <td>
                          <a href={`tel:${c.phone}`} className="flex items-center gap-1.5 text-sm text-slate-700 hover:text-pitch-700">
                            <Phone className="h-3.5 w-3.5 text-slate-400" /> {c.phone}
                          </a>
                          {c.email && (
                            <a href={`mailto:${c.email}`} className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 hover:text-pitch-700">
                              <Mail className="h-3 w-3" /> {c.email}
                            </a>
                          )}
                        </td>
                        <td className="text-slate-900">{c.total_bookings || 0}</td>
                        <td className="font-semibold text-slate-900">{formatTaka(c.total_spent)}</td>
                        <td className="text-sm text-slate-600">{c.last_booking_date ? formatDateStr(c.last_booking_date) : '—'}</td>
                        <td>
                          <div className="flex max-w-[240px] flex-wrap items-center gap-1.5">
                            {(c.tags || []).map((t) => (
                              <span key={t} className={TAG_STYLES[t] || 'badge-slate'}>
                                {t}
                                <button
                                  type="button"
                                  onClick={() => patch(c, { tags: (c.tags || []).filter((x) => x !== t) }, `Removed tag ${t}.`)}
                                  disabled={busy === c.id}
                                  className="opacity-50 transition hover:opacity-100"
                                  aria-label={`Remove tag ${t}`}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                            {addingTag?.id === c.id ? (
                              <div className="flex w-full flex-col gap-1.5">
                                <div className="flex items-center gap-1">
                                  <input
                                    autoFocus
                                    type="text"
                                    value={addingTag.value}
                                    onChange={(e) => setAddingTag({ id: c.id, value: e.target.value })}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') addTag(c, addingTag.value)
                                      if (e.key === 'Escape') setAddingTag(null)
                                    }}
                                    placeholder="Tag"
                                    className="input h-8 w-28 px-2 py-1 text-xs"
                                  />
                                  <button type="button" onClick={() => addTag(c, addingTag.value)} className="btn-primary btn-sm px-2" aria-label="Add tag">
                                    {busy === c.id ? <Spinner className="h-3 w-3" /> : <Check className="h-3.5 w-3.5" />}
                                  </button>
                                  <button type="button" onClick={() => setAddingTag(null)} className="btn-ghost btn-sm px-2" aria-label="Cancel">
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  {QUICK_TAGS.filter((t) => !(c.tags || []).includes(t)).map((t) => (
                                    <button key={t} type="button" onClick={() => addTag(c, t)} className="chip px-2 py-0.5 text-[11px] hover:border-pitch-300">
                                      {t}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setAddingTag({ id: c.id, value: '' })}
                                className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-500 transition hover:border-pitch-400 hover:text-pitch-700"
                              >
                                <Plus className="h-3 w-3" /> Tag
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="min-w-[200px]">
                          {editingNotes?.id === c.id ? (
                            <div className="flex items-start gap-1">
                              <textarea
                                autoFocus
                                rows={2}
                                value={editingNotes.value}
                                onChange={(e) => setEditingNotes({ id: c.id, value: e.target.value })}
                                onKeyDown={(e) => e.key === 'Escape' && setEditingNotes(null)}
                                className="input px-2 py-1.5 text-xs"
                              />
                              <div className="flex flex-col gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (await patch(c, { notes: editingNotes.value.trim() || null }, 'Note saved.')) setEditingNotes(null)
                                  }}
                                  disabled={busy === c.id}
                                  className="btn-primary btn-sm px-2"
                                  aria-label="Save note"
                                >
                                  {busy === c.id ? <Spinner className="h-3 w-3" /> : <Check className="h-3.5 w-3.5" />}
                                </button>
                                <button type="button" onClick={() => setEditingNotes(null)} className="btn-ghost btn-sm px-2" aria-label="Cancel">
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingNotes({ id: c.id, value: c.notes || '' })}
                              className="group flex w-full items-start gap-1.5 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-slate-100"
                              title="Edit note"
                            >
                              <span className={c.notes ? 'text-slate-700' : 'text-slate-400'}>{c.notes || 'Add a note…'}</span>
                              <Pencil className="mt-0.5 h-3 w-3 flex-shrink-0 text-slate-400 opacity-0 transition group-hover:opacity-100" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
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
    </div>
  )
}
