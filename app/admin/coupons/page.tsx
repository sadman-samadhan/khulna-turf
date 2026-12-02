'use client'

import { useMemo, useState, type SubmitEvent } from 'react'
import { Check, Copy, Percent, Plus, Search, Tag, Trash2 } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, FormField, Modal, PageBody, SkeletonRows, Spinner, Toggle, parseNumber } from '@/components/admin/ui'
import { formatDateStr } from '@/components/admin/format'
import { Coupon } from '@/types/turf'
import { formatTaka, venueNow } from '@/utils/time'

const SPORTS = [
  { value: 'football', label: '⚽ Football' },
  { value: 'cricket', label: '🏏 Cricket' },
  { value: 'badminton', label: '🏸 Badminton' },
  { value: 'swimming', label: '🏊 Swimming' },
]

function isExpired(c: Coupon) {
  return !!c.valid_until && new Date(c.valid_until).getTime() < Date.now()
}
function isUsedUp(c: Coupon) {
  return !!c.usage_limit && (c.used_count || 0) >= c.usage_limit
}

export default function AdminCouponsPage() {
  const toast = useToast()
  const { canManageVenue } = useAdminRole()
  const couponsQuery = useAdminData<Coupon[]>('/api/coupons')
  const coupons = useMemo(() => couponsQuery.data ?? [], [couponsQuery.data])
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? coupons.filter((c) => c.code.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)) : coupons
  }, [coupons, search])

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(code)
      window.setTimeout(() => setCopied((c) => (c === code ? null : c)), 1500)
    } catch {
      toast.error('Could not copy to clipboard.')
    }
  }

  const toggleActive = async (coupon: Coupon) => {
    setBusy(coupon.id)
    try {
      const updated = await adminFetch<Coupon>('/api/coupons', { method: 'PATCH', body: { id: coupon.id, is_active: !coupon.is_active } })
      couponsQuery.setData((prev) => (prev ? prev.map((c) => (c.id === coupon.id ? { ...c, ...updated } : c)) : prev))
      toast.success(`${coupon.code} ${updated.is_active ? 'activated' : 'paused'}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (coupon: Coupon) => {
    if (!window.confirm(`Delete coupon ${coupon.code}? Customers will no longer be able to use it.`)) return
    setBusy(coupon.id)
    try {
      await adminFetch(`/api/coupons?id=${encodeURIComponent(coupon.id)}`, { method: 'DELETE' })
      couponsQuery.setData((prev) => (prev ? prev.filter((c) => c.id !== coupon.id) : prev))
      toast.success(`${coupon.code} deleted.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const loading = couponsQuery.loading && !couponsQuery.data
  const activeCount = coupons.filter((c) => c.is_active && !isExpired(c) && !isUsedUp(c)).length

  return (
    <div>
      <AdminHeader
        title="Coupons"
        subtitle="Promo codes customers can enter at checkout."
        actions={
          canManageVenue ? (
            <button type="button" onClick={() => setCreating(true)} className="btn-primary">
              <Plus className="h-4 w-4" />
              New coupon
            </button>
          ) : undefined
        }
      />

      <PageBody>
        {couponsQuery.error && <Alert tone="error">{couponsQuery.error}</Alert>}
        {!canManageVenue && <Alert tone="info">You have view-only access to coupons.</Alert>}

        <div className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              {loading ? 'Loading…' : `${coupons.length} coupon${coupons.length === 1 ? '' : 's'} · ${activeCount} usable now`}
            </p>
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search codes…" className="input pl-10" />
            </div>
          </div>

          {loading ? (
            <SkeletonRows rows={4} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Tag}
              title={coupons.length === 0 ? 'No coupons yet' : 'No coupons match'}
              description={coupons.length === 0 ? 'Create a code like EID200 for a fixed or percentage discount.' : undefined}
              action={
                canManageVenue && coupons.length === 0 ? (
                  <button type="button" onClick={() => setCreating(true)} className="btn-primary btn-sm">
                    <Plus className="h-4 w-4" /> New coupon
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base min-w-[860px]">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Discount</th>
                    <th>Conditions</th>
                    <th>Usage</th>
                    <th>Valid until</th>
                    <th>Status</th>
                    {canManageVenue && <th className="text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => {
                    const expired = isExpired(c)
                    const usedUp = isUsedUp(c)
                    const used = c.used_count || 0
                    return (
                      <tr key={c.id}>
                        <td>
                          <button
                            type="button"
                            onClick={() => copy(c.code)}
                            className="group inline-flex items-center gap-2 rounded-lg border border-dashed border-pitch-300 bg-pitch-50 px-2.5 py-1 font-mono text-sm font-bold text-pitch-800 transition hover:bg-pitch-100"
                            title="Copy code"
                          >
                            {c.code}
                            {copied === c.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 opacity-50 group-hover:opacity-100" />}
                          </button>
                          {c.description && <p className="mt-1 max-w-[220px] truncate text-xs text-slate-500">{c.description}</p>}
                        </td>
                        <td>
                          <p className="font-semibold text-slate-900">
                            {c.discount_type === 'percentage' ? `${c.discount_value}% off` : `${formatTaka(c.discount_value)} off`}
                          </p>
                          {c.discount_type === 'percentage' && c.max_discount ? <p className="text-xs text-slate-500">up to {formatTaka(c.max_discount)}</p> : null}
                        </td>
                        <td className="text-xs text-slate-600">
                          {Number(c.min_order_amount || 0) > 0 ? <p>Min. booking {formatTaka(c.min_order_amount)}</p> : <p>Any booking</p>}
                          {c.applicable_sports && c.applicable_sports.length > 0 && <p className="capitalize">{c.applicable_sports.join(', ')} only</p>}
                        </td>
                        <td>
                          <p className="text-sm text-slate-900">
                            {used}
                            <span className="text-slate-400"> / {c.usage_limit ? c.usage_limit : '∞'}</span>
                          </p>
                          {c.usage_limit ? (
                            <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                              <div className={`h-full rounded-full ${usedUp ? 'bg-rose-400' : 'bg-pitch-500'}`} style={{ width: `${Math.min(100, (used / c.usage_limit) * 100)}%` }} />
                            </div>
                          ) : null}
                        </td>
                        <td className="text-sm text-slate-600">{c.valid_until ? formatDateStr(c.valid_until.slice(0, 10)) : 'No expiry'}</td>
                        <td>
                          {expired ? (
                            <span className="badge-red">Expired</span>
                          ) : usedUp ? (
                            <span className="badge-slate">Used up</span>
                          ) : c.is_active ? (
                            <span className="badge-green">Active</span>
                          ) : (
                            <span className="badge-slate">Paused</span>
                          )}
                        </td>
                        {canManageVenue && (
                          <td>
                            <div className="flex items-center justify-end gap-2">
                              <Toggle checked={c.is_active} onChange={() => toggleActive(c)} disabled={busy === c.id} />
                              <button
                                type="button"
                                onClick={() => remove(c)}
                                disabled={busy === c.id}
                                className="btn-ghost btn-sm px-2 text-rose-600 hover:!bg-rose-50"
                                aria-label={`Delete ${c.code}`}
                              >
                                {busy === c.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-4 w-4" />}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </PageBody>

      {creating && (
        <CouponModal
          onClose={() => setCreating(false)}
          onCreated={(c) => {
            couponsQuery.setData((prev) => [c, ...(prev ?? [])])
            setCreating(false)
            toast.success(`Coupon ${c.code} created.`)
          }}
        />
      )}
    </div>
  )
}

function CouponModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: Coupon) => void }) {
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<'fixed' | 'percentage'>('fixed')
  const [value, setValue] = useState('')
  const [minOrder, setMinOrder] = useState('')
  const [maxDiscount, setMaxDiscount] = useState('')
  const [usageLimit, setUsageLimit] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [sports, setSports] = useState<string[]>([])
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const today = venueNow().date

  const valueNum = parseNumber(value)
  const errors = {
    code: !/^[A-Z0-9_-]{3,20}$/.test(code.trim()) ? 'Use 3–20 letters, numbers, - or _.' : '',
    value:
      valueNum === null || valueNum <= 0
        ? 'Enter a discount above 0.'
        : type === 'percentage' && valueNum > 100
          ? 'A percentage cannot be more than 100.'
          : '',
    minOrder: minOrder && (parseNumber(minOrder) ?? -1) < 0 ? 'Must be 0 or more.' : '',
    maxDiscount: maxDiscount && (parseNumber(maxDiscount) ?? -1) <= 0 ? 'Must be above 0.' : '',
    usageLimit: usageLimit && ((parseNumber(usageLimit) ?? -1) < 0 || !Number.isInteger(parseNumber(usageLimit))) ? 'Whole number, 0 = unlimited.' : '',
    validUntil: validUntil && validUntil < today ? 'Pick today or a future date.' : '',
  }
  const invalid = Object.values(errors).some(Boolean)

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched(true)
    setError('')
    if (invalid) return
    setSaving(true)
    try {
      const created = await adminFetch<Coupon>('/api/coupons', {
        method: 'POST',
        body: {
          code: code.trim().toUpperCase(),
          description: description.trim() || null,
          discount_type: type,
          discount_value: valueNum,
          min_order_amount: parseNumber(minOrder) ?? 0,
          max_discount: type === 'percentage' ? parseNumber(maxDiscount) : null,
          usage_limit: parseNumber(usageLimit) ?? 0,
          applicable_sports: sports,
          // End of the chosen day in Bangladesh time
          valid_until: validUntil ? new Date(`${validUntil}T23:59:59+06:00`).toISOString() : null,
          is_active: true,
        },
      })
      onCreated(created)
    } catch (err) {
      setError(errorMessage(err, 'Could not create the coupon.'))
    } finally {
      setSaving(false)
    }
  }

  const err = (k: keyof typeof errors) => (touched ? errors[k] : '')

  return (
    <Modal
      open
      onClose={onClose}
      icon={Tag}
      title="New coupon"
      description="Customers enter this code at checkout."
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" form="coupon-form" disabled={saving} className="btn-primary">
            {saving && <Spinner />} Create coupon
          </button>
        </>
      }
    >
      <form id="coupon-form" onSubmit={submit} noValidate className="space-y-4">
        <FormField label="Code" required htmlFor="code" error={err('code')}>
          <input
            id="code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
            className="input font-mono uppercase tracking-wider"
            placeholder="EID200"
            autoFocus
          />
        </FormField>
        <FormField label="Description" htmlFor="desc" hint="Internal reminder, e.g. “Eid campaign”.">
          <input id="desc" type="text" value={description} onChange={(e) => setDescription(e.target.value)} className="input" />
        </FormField>

        <div>
          <span className="label">Discount type</span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'fixed', label: 'Fixed amount', icon: Tag },
                { value: 'percentage', label: 'Percentage', icon: Percent },
              ] as const
            ).map(({ value: v, label, icon: Icon }) => (
              <button
                key={v}
                type="button"
                onClick={() => setType(v)}
                aria-pressed={type === v}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  type === v ? 'border-pitch-500 bg-pitch-50 text-pitch-800 ring-2 ring-pitch-500/20' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={type === 'percentage' ? 'Percent off' : 'Amount off (৳)'} required htmlFor="value" error={err('value')}>
            <input id="value" type="number" min={1} max={type === 'percentage' ? 100 : undefined} value={value} onChange={(e) => setValue(e.target.value)} className="input" />
          </FormField>
          {type === 'percentage' ? (
            <FormField label="Max discount (৳)" htmlFor="max" hint="Optional cap" error={err('maxDiscount')}>
              <input id="max" type="number" min={1} value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} className="input" />
            </FormField>
          ) : (
            <FormField label="Minimum booking (৳)" htmlFor="min" hint="Optional" error={err('minOrder')}>
              <input id="min" type="number" min={0} value={minOrder} onChange={(e) => setMinOrder(e.target.value)} className="input" />
            </FormField>
          )}
          {type === 'percentage' && (
            <FormField label="Minimum booking (৳)" htmlFor="min" hint="Optional" error={err('minOrder')}>
              <input id="min" type="number" min={0} value={minOrder} onChange={(e) => setMinOrder(e.target.value)} className="input" />
            </FormField>
          )}
          <FormField label="Usage limit" htmlFor="limit" hint="Total uses. Blank = unlimited." error={err('usageLimit')}>
            <input id="limit" type="number" min={0} step={1} value={usageLimit} onChange={(e) => setUsageLimit(e.target.value)} className="input" />
          </FormField>
          <FormField label="Valid until" htmlFor="until" hint="Optional. Last day the code works." error={err('validUntil')}>
            <input id="until" type="date" min={today} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="input" />
          </FormField>
        </div>

        <div>
          <span className="label">Only for</span>
          <div className="flex flex-wrap gap-2">
            {SPORTS.map((s) => {
              const on = sports.includes(s.value)
              return (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSports((prev) => (on ? prev.filter((x) => x !== s.value) : [...prev, s.value]))}
                  aria-pressed={on}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? 'border-pitch-500 bg-pitch-50 text-pitch-800' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}
                >
                  {s.label}
                </button>
              )
            })}
          </div>
          <p className="hint">Leave all unselected to allow every sport.</p>
        </div>

        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Modal>
  )
}
