'use client'

import { useState, type SubmitEvent } from 'react'
import { Clock, Flame, Pencil, Plus, Trash2, X } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, FormField, Modal, PageBody, SkeletonCards, Spinner, Toggle, parseNumber } from '@/components/admin/ui'
import { ComboOffer, ComboSlot, Field } from '@/types/turf'
import { getSlotDuration } from '@/utils/slotGenerator'
import { formatTaka } from '@/utils/time'

function durationLabel(minutes: number) {
  if (minutes % 60 === 0) return `${minutes / 60} hr${minutes > 60 ? 's' : ''}`
  if (minutes > 60) return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`
  return `${minutes} min`
}

export default function AdminCombosPage() {
  const toast = useToast()
  const { canManageVenue } = useAdminRole()
  const combosQuery = useAdminData<ComboOffer[]>('/api/combos?all=true')
  const fieldsQuery = useAdminData<Field[]>('/api/fields?all=true')
  const combos = combosQuery.data ?? []
  const fields = fieldsQuery.data ?? []
  const [editing, setEditing] = useState<ComboOffer | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const fieldName = (id: string) => fields.find((f) => f.id === id)?.name || 'Unknown arena'

  const toggleActive = async (combo: ComboOffer) => {
    setBusy(combo.id)
    try {
      const updated = await adminFetch<ComboOffer>('/api/combos', { method: 'PATCH', body: { id: combo.id, is_active: !combo.is_active } })
      combosQuery.setData((prev) => (prev ? prev.map((c) => (c.id === combo.id ? { ...c, ...updated } : c)) : prev))
      toast.success(`${combo.name} ${updated.is_active ? 'is now live' : 'hidden from the website'}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (combo: ComboOffer) => {
    if (!window.confirm(`Delete the combo "${combo.name}"? This cannot be undone.`)) return
    setBusy(combo.id)
    try {
      await adminFetch(`/api/combos?id=${encodeURIComponent(combo.id)}`, { method: 'DELETE' })
      combosQuery.setData((prev) => (prev ? prev.filter((c) => c.id !== combo.id) : prev))
      toast.success(`${combo.name} deleted.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const loading = combosQuery.loading && !combosQuery.data

  return (
    <div>
      <AdminHeader
        title="Combo packages"
        subtitle="Bundle sessions across arenas — e.g. football followed by a swim — at a single price."
        actions={
          canManageVenue ? (
            <button type="button" onClick={() => setEditing('new')} className="btn-primary" disabled={fields.length === 0}>
              <Plus className="h-4 w-4" />
              New combo
            </button>
          ) : undefined
        }
      />

      <PageBody>
        {(combosQuery.error || fieldsQuery.error) && <Alert tone="error">{combosQuery.error || fieldsQuery.error}</Alert>}
        {!canManageVenue && <Alert tone="info">You have view-only access to combo packages.</Alert>}

        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <SkeletonCards count={3} className="h-64" />
          </div>
        ) : combos.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Flame}
              title="No combo packages yet"
              description="Create a package like “Football 1.5 hrs + Pool 1 hr” to sell more sessions."
              action={
                canManageVenue && fields.length > 0 ? (
                  <button type="button" onClick={() => setEditing('new')} className="btn-primary btn-sm">
                    <Plus className="h-4 w-4" /> New combo
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {combos.map((combo, i) => {
              const savings = Number(combo.original_price) - Number(combo.combo_price)
              return (
                <article
                  key={combo.id}
                  className={`card card-hover flex animate-fade-up flex-col p-5 ${combo.is_active ? '' : 'opacity-75'}`}
                  style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-slate-900">{combo.name}</h2>
                      {combo.description && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{combo.description}</p>}
                    </div>
                    <span className={combo.is_active ? 'badge-green' : 'badge-slate'}>{combo.is_active ? 'Live' : 'Hidden'}</span>
                  </div>

                  <ol className="mt-4 space-y-2">
                    {combo.slots.map((s, idx) => (
                      <li key={idx} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-pitch-100 text-xs font-bold text-pitch-700">{idx + 1}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900">{s.label}</p>
                          <p className="truncate text-xs text-slate-500">{fieldName(s.field_id)}</p>
                        </div>
                        <span className="flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="h-3 w-3" /> {durationLabel(s.duration_minutes)}
                        </span>
                      </li>
                    ))}
                  </ol>

                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div>
                      <p className="font-display text-2xl font-bold text-pitch-700">{formatTaka(combo.combo_price)}</p>
                      <p className="text-sm text-slate-400">
                        <span className="line-through">{formatTaka(combo.original_price)}</span>
                        {savings > 0 && <span className="ml-2 font-semibold text-amber-600">Save {formatTaka(savings)}</span>}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500">Advance {formatTaka(combo.advance_fee ?? 0)}</p>
                  </div>

                  {canManageVenue && (
                    <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                      <Toggle checked={combo.is_active} onChange={() => toggleActive(combo)} disabled={busy === combo.id} label={combo.is_active ? 'Live' : 'Hidden'} />
                      <div className="ml-auto flex gap-1">
                        <button type="button" onClick={() => setEditing(combo)} className="btn-ghost btn-sm">
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(combo)}
                          disabled={busy === combo.id}
                          className="btn-ghost btn-sm text-rose-600 hover:!bg-rose-50"
                          aria-label={`Delete ${combo.name}`}
                        >
                          {busy === combo.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </PageBody>

      {editing && (
        <ComboModal
          key={editing === 'new' ? 'new' : editing.id}
          combo={editing === 'new' ? null : editing}
          fields={fields}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            combosQuery.setData((prev) => {
              const list = prev ?? []
              return isNew ? [saved, ...list] : list.map((c) => (c.id === saved.id ? { ...c, ...saved } : c))
            })
            setEditing(null)
            toast.success(isNew ? `Combo "${saved.name}" created.` : `Combo "${saved.name}" saved.`)
          }}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

interface ActivityRow {
  field_id: string
  label: string
  duration: string
}

function ComboModal({
  combo,
  fields,
  onClose,
  onSaved,
}: {
  combo: ComboOffer | null
  fields: Field[]
  onClose: () => void
  onSaved: (combo: ComboOffer, isNew: boolean) => void
}) {
  const bookable = fields.filter((f) => f.status !== 'inactive')
  const defaultRow = (f?: Field): ActivityRow => ({
    field_id: f?.id ?? '',
    label: f ? `${f.name}` : '',
    duration: f ? String(getSlotDuration(f)) : '60',
  })

  const [name, setName] = useState(combo?.name ?? '')
  const [description, setDescription] = useState(combo?.description ?? '')
  const [rows, setRows] = useState<ActivityRow[]>(
    combo?.slots?.length
      ? combo.slots.map((s) => ({ field_id: s.field_id, label: s.label, duration: String(s.duration_minutes) }))
      : bookable.slice(0, 2).map((f) => defaultRow(f))
  )
  const [comboPrice, setComboPrice] = useState(combo ? String(combo.combo_price) : '')
  const [originalPrice, setOriginalPrice] = useState(combo ? String(combo.original_price) : '')
  const [advance, setAdvance] = useState(String(combo?.advance_fee ?? 500))
  const [displayOrder, setDisplayOrder] = useState(String(combo?.display_order ?? 0))
  const [isActive, setIsActive] = useState(combo?.is_active ?? true)
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const updateRow = (idx: number, patch: Partial<ActivityRow>) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)))

  const changeArena = (idx: number, fieldId: string) => {
    const f = fields.find((x) => x.id === fieldId)
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r
        const prevField = fields.find((x) => x.id === r.field_id)
        // Keep a custom label, but replace one that was just the old arena's name
        const label = !r.label.trim() || r.label === prevField?.name ? f?.name ?? '' : r.label
        // The booking page reserves one slot of the arena per activity, so match its slot length
        return { field_id: fieldId, label, duration: f ? String(getSlotDuration(f)) : r.duration }
      })
    )
  }

  // Suggested original price: one on-peak slot of each arena
  const suggestedOriginal = rows.reduce((sum, r) => {
    const f = fields.find((x) => x.id === r.field_id)
    return sum + (f ? Number(f.on_peak_price || f.hourly_rate || 0) : 0)
  }, 0)

  const comboNum = parseNumber(comboPrice)
  const originalNum = parseNumber(originalPrice)
  const advanceNum = parseNumber(advance)

  const rowErrors = rows.map((r) => {
    if (!r.field_id) return 'Pick an arena.'
    const d = parseNumber(r.duration)
    if (d === null || d < 15) return 'Duration must be at least 15 minutes.'
    return ''
  })
  const errors = {
    name: !name.trim() ? 'Give the combo a name.' : '',
    rows: rows.length === 0 ? 'Add at least one activity.' : '',
    combo: comboNum === null || comboNum <= 0 ? 'Enter a price above 0.' : '',
    original: originalNum === null || originalNum <= 0 ? 'Enter a price above 0.' : '',
    advance: advanceNum === null || advanceNum < 0 ? 'Advance must be 0 or more.' : comboNum !== null && advanceNum > comboNum ? 'Advance cannot exceed the combo price.' : '',
  }
  const invalid = Object.values(errors).some(Boolean) || rowErrors.some(Boolean)

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched(true)
    setError('')
    if (invalid) {
      setError('Please fix the highlighted fields.')
      return
    }
    const slots: ComboSlot[] = rows.map((r) => ({
      field_id: r.field_id,
      label: r.label.trim() || fields.find((f) => f.id === r.field_id)?.name || 'Activity',
      duration_minutes: Number(r.duration),
    }))
    const body = {
      name: name.trim(),
      description: description.trim() || null,
      slots,
      combo_price: comboNum,
      original_price: originalNum,
      advance_fee: advanceNum,
      display_order: parseNumber(displayOrder) ?? 0,
      is_active: isActive,
    }
    setSaving(true)
    try {
      const saved = combo
        ? await adminFetch<ComboOffer>('/api/combos', { method: 'PATCH', body: { id: combo.id, ...body } })
        : await adminFetch<ComboOffer>('/api/combos', { method: 'POST', body })
      onSaved(saved, !combo)
    } catch (err) {
      setError(errorMessage(err, 'Could not save the combo.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={Flame}
      title={combo ? `Edit ${combo.name}` : 'New combo package'}
      description="Customers book one slot of each arena, back to back, at the combo price."
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" form="combo-form" disabled={saving} className="btn-primary">
            {saving && <Spinner />} {combo ? 'Save combo' : 'Create combo'}
          </button>
        </>
      }
    >
      <form id="combo-form" onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Name" required htmlFor="combo-name" error={touched ? errors.name : ''} className="sm:col-span-2">
            <input id="combo-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="e.g. Match & Splash" />
          </FormField>
          <FormField label="Description" htmlFor="combo-desc" className="sm:col-span-2">
            <textarea id="combo-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="input" />
          </FormField>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">Activities</span>
            <button type="button" onClick={() => setRows((prev) => [...prev, defaultRow()])} className="btn-ghost btn-sm text-pitch-700">
              <Plus className="h-3.5 w-3.5" /> Add activity
            </button>
          </div>
          {touched && errors.rows && <p className="mb-2 text-xs font-medium text-rose-600">{errors.rows}</p>}
          <div className="space-y-3">
            {rows.map((row, idx) => (
              <div key={idx} className={`rounded-2xl border p-3.5 ${touched && rowErrors[idx] ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-slate-50/50'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Activity {idx + 1}</span>
                  {rows.length > 1 && (
                    <button type="button" onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove activity">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="mt-2 grid gap-3 sm:grid-cols-[1.3fr_1.3fr_0.8fr]">
                  <div>
                    <label className="label text-xs" htmlFor={`arena-${idx}`}>
                      Arena <span className="text-rose-500">*</span>
                    </label>
                    <select id={`arena-${idx}`} value={row.field_id} onChange={(e) => changeArena(idx, e.target.value)} className="input">
                      <option value="">Select arena…</option>
                      {fields.map((f) => (
                        <option key={f.id} value={f.id} disabled={f.status === 'inactive'}>
                          {f.name}
                          {f.status !== 'active' ? ` (${f.status})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label text-xs" htmlFor={`label-${idx}`}>
                      Label
                    </label>
                    <input id={`label-${idx}`} type="text" value={row.label} onChange={(e) => updateRow(idx, { label: e.target.value })} className="input" placeholder="Football match" />
                  </div>
                  <div>
                    <label className="label text-xs" htmlFor={`dur-${idx}`}>
                      Minutes
                    </label>
                    <input id={`dur-${idx}`} type="number" min={15} step={15} value={row.duration} onChange={(e) => updateRow(idx, { duration: e.target.value })} className="input" />
                  </div>
                </div>
                {touched && rowErrors[idx] && <p className="mt-2 text-xs font-medium text-rose-600">{rowErrors[idx]}</p>}
              </div>
            ))}
          </div>
          <p className="hint">Duration defaults to the arena&apos;s slot length — the booking page reserves one slot of that arena per activity.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            label="Regular price (৳)"
            required
            htmlFor="orig"
            error={touched ? errors.original : ''}
            hint={
              suggestedOriginal > 0 ? (
                <button type="button" className="font-medium text-pitch-700 hover:underline" onClick={() => setOriginalPrice(String(suggestedOriginal))}>
                  Use on-peak total {formatTaka(suggestedOriginal)}
                </button>
              ) : undefined
            }
          >
            <input id="orig" type="number" min={0} value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value)} className="input" />
          </FormField>
          <FormField label="Combo price (৳)" required htmlFor="combo-price" error={touched ? errors.combo : ''}>
            <input id="combo-price" type="number" min={0} value={comboPrice} onChange={(e) => setComboPrice(e.target.value)} className="input" />
          </FormField>
          <FormField label="Advance (৳)" required htmlFor="combo-adv" error={touched ? errors.advance : ''} hint="0 = no advance">
            <input id="combo-adv" type="number" min={0} value={advance} onChange={(e) => setAdvance(e.target.value)} className="input" />
          </FormField>
        </div>
        {comboNum !== null && originalNum !== null && comboNum > 0 && originalNum > 0 && (
          <p className={`text-sm ${comboNum < originalNum ? 'text-pitch-700' : 'text-amber-700'}`}>
            {comboNum < originalNum
              ? `Customers save ${formatTaka(originalNum - comboNum)} (${Math.round(((originalNum - comboNum) / originalNum) * 100)}%).`
              : 'The combo price is not lower than the regular price.'}
          </p>
        )}

        <div className="grid items-end gap-4 sm:grid-cols-2">
          <FormField label="Display order" htmlFor="combo-order" hint="Lower numbers show first.">
            <input id="combo-order" type="number" min={0} value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} className="input" />
          </FormField>
          <div className="pb-6">
            <Toggle checked={isActive} onChange={setIsActive} label="Show on website" description="Customers can book it right away." />
          </div>
        </div>

        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Modal>
  )
}
