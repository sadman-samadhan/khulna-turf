'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Clock, Layers, Pencil, PlusCircle, Trash2, Wallet } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, PageBody, SkeletonCards, Spinner } from '@/components/admin/ui'
import { Field } from '@/types/turf'
import { getSlotDuration } from '@/utils/slotGenerator'
import { formatTaka } from '@/utils/time'

const STATUS_STYLES: Record<Field['status'], { badge: string; label: string }> = {
  active: { badge: 'badge-green', label: 'Active' },
  maintenance: { badge: 'badge-amber', label: 'Maintenance' },
  inactive: { badge: 'badge-slate', label: 'Inactive' },
}

const SPORT_EMOJI: Record<string, string> = { football: '⚽', cricket: '🏏', badminton: '🏸', swimming: '🏊', other: '🎯' }

export default function AdminFieldsPage() {
  const toast = useToast()
  const { canManageVenue } = useAdminRole()
  const fieldsQuery = useAdminData<Field[]>('/api/fields?all=true')
  const fields = fieldsQuery.data ?? []
  const [busy, setBusy] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<{ id: string; message: string } | null>(null)

  const setStatus = async (field: Field, status: Field['status']) => {
    if (status === field.status) return
    setBusy(field.id)
    try {
      const updated = await adminFetch<Field>('/api/fields', { method: 'PUT', body: { id: field.id, status } })
      fieldsQuery.setData((prev) => (prev ? prev.map((f) => (f.id === field.id ? { ...f, ...updated } : f)) : prev))
      toast.success(`${field.name} is now ${STATUS_STYLES[status].label.toLowerCase()}.`)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not change the status.'))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (field: Field) => {
    if (!window.confirm(`Delete "${field.name}" permanently? This cannot be undone.`)) return
    setBusy(field.id)
    setDeleteError(null)
    try {
      await adminFetch('/api/fields?id=' + encodeURIComponent(field.id), { method: 'DELETE' })
      fieldsQuery.setData((prev) => (prev ? prev.filter((f) => f.id !== field.id) : prev))
      toast.success(`${field.name} deleted.`)
    } catch (err) {
      setDeleteError({ id: field.id, message: errorMessage(err, 'Could not delete the arena.') })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <AdminHeader
        title="Arenas"
        subtitle="Football turfs, courts and pools customers can book."
        actions={
          canManageVenue ? (
            <Link href="/admin/fields/new" className="btn-primary">
              <PlusCircle className="h-4 w-4" />
              Add arena
            </Link>
          ) : undefined
        }
      />

      <PageBody>
        {fieldsQuery.error && <Alert tone="error">{fieldsQuery.error}</Alert>}

        {fieldsQuery.loading && !fieldsQuery.data ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <SkeletonCards count={3} className="h-[380px]" />
          </div>
        ) : fields.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Layers}
              title="No arenas yet"
              description="Add your first arena — the booking schedule is created automatically."
              action={
                canManageVenue ? (
                  <Link href="/admin/fields/new" className="btn-primary btn-sm">
                    <PlusCircle className="h-4 w-4" /> Add arena
                  </Link>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {fields.map((field, i) => {
              const status = STATUS_STYLES[field.status] || STATUS_STYLES.inactive
              return (
                <article
                  key={field.id}
                  className="card card-hover flex animate-fade-up flex-col overflow-hidden"
                  style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}
                >
                  <div className="relative aspect-[16/9] bg-slate-100">
                    {field.cover_image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={field.cover_image_url} alt="" className={`h-full w-full object-cover ${field.status !== 'active' ? 'grayscale-[60%]' : ''}`} />
                    ) : (
                      <div className="flex h-full items-center justify-center text-4xl">{SPORT_EMOJI[field.sport_type] || '🏟️'}</div>
                    )}
                    <span className={`${status.badge} absolute left-3 top-3 shadow-sm`}>{status.label}</span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold text-slate-900">{field.name}</h2>
                        <p className="text-sm capitalize text-slate-500">
                          {SPORT_EMOJI[field.sport_type]} {field.sport_type}
                          {field.size ? ` · ${field.size}` : ''}
                        </p>
                      </div>
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="flex items-center gap-1 text-xs text-slate-500">
                          <Wallet className="h-3.5 w-3.5" /> Per slot
                        </dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {formatTaka(field.off_peak_price || field.hourly_rate)} – {formatTaka(field.super_peak_price || field.hourly_rate)}
                        </dd>
                        <dd className="text-xs text-slate-500">Advance {formatTaka(field.advance_fee ?? 0)}</dd>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="h-3.5 w-3.5" /> Hours
                        </dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          Open 24 hours
                        </dd>
                        <dd className="text-xs text-slate-500">{getSlotDuration(field)} min slots</dd>
                      </div>
                    </dl>

                    {deleteError?.id === field.id && (
                      <Alert tone="error" className="mt-4" onDismiss={() => setDeleteError(null)}>
                        {deleteError.message}
                      </Alert>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                      {canManageVenue ? (
                        <>
                          <select
                            value={field.status}
                            onChange={(e) => setStatus(field, e.target.value as Field['status'])}
                            disabled={busy === field.id}
                            className="input w-auto flex-1 py-2"
                            aria-label="Status"
                          >
                            <option value="active">Active</option>
                            <option value="maintenance">Maintenance</option>
                            <option value="inactive">Inactive</option>
                          </select>
                          <Link href={`/admin/fields/${field.id}`} className="btn-secondary">
                            <Pencil className="h-4 w-4" /> Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => remove(field)}
                            disabled={busy === field.id}
                            className="btn-ghost px-2.5 text-rose-600 hover:!bg-rose-50"
                            aria-label={`Delete ${field.name}`}
                            title="Delete"
                          >
                            {busy === field.id ? <Spinner /> : <Trash2 className="h-4 w-4" />}
                          </button>
                        </>
                      ) : (
                        <Link href={`/admin/fields/${field.id}`} className="btn-secondary w-full">
                          View details
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </PageBody>
    </div>
  )
}
