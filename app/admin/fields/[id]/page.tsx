'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Layers } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import FieldForm, { type FieldPayload } from '@/components/admin/FieldForm'
import { useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, PageBody, SkeletonCards } from '@/components/admin/ui'
import { Field } from '@/types/turf'

const PRICE_KEYS = ['off_peak_price', 'on_peak_price', 'super_peak_price'] as const

export default function EditFieldPage() {
  const params = useParams<{ id: string }>()
  const fieldId = params.id
  const router = useRouter()
  const toast = useToast()
  const { canManageVenue } = useAdminRole()
  const fieldsQuery = useAdminData<Field[]>('/api/fields?all=true')
  const field = fieldsQuery.data?.find((f) => f.id === fieldId)

  const save = async (payload: FieldPayload) => {
    if (!field) return
    try {
      await adminFetch<Field>('/api/fields', { method: 'PUT', body: { id: field.id, ...payload } })

      // Price changes: go through the slot-settings endpoint too, which clears future open
      // slot rows so the new prices apply straight away.
      const pricesChanged = PRICE_KEYS.some((k) => Number(field[k] ?? 0) !== Number(payload[k] ?? 0))
      if (pricesChanged) {
        await adminFetch('/api/slots', {
          method: 'POST',
          body: {
            action: 'save_slot_settings',
            field_id: field.id,
            off_peak_price: payload.off_peak_price,
            on_peak_price: payload.on_peak_price,
            super_peak_price: payload.super_peak_price,
          },
        })
      }

      toast.success(`${payload.name} saved.`)
      router.push('/admin/fields')
    } catch (err) {
      return errorMessage(err, 'Could not save the arena.')
    }
  }

  const loading = fieldsQuery.loading && !fieldsQuery.data

  return (
    <div>
      <AdminHeader
        title={field ? `Edit ${field.name}` : 'Edit arena'}
        subtitle="Update prices, photos and rules."
        back={{ href: '/admin/fields', label: 'Arenas' }}
      />
      <PageBody className="max-w-4xl">
        {fieldsQuery.error && <Alert tone="error">{fieldsQuery.error}</Alert>}
        {!canManageVenue && field && <Alert tone="info">You have view-only access. Only admins can edit arenas.</Alert>}

        {loading ? (
          <div className="space-y-6">
            <SkeletonCards count={3} className="h-56" />
          </div>
        ) : !field ? (
          <div className="card">
            <EmptyState
              icon={Layers}
              title="Arena not found"
              description="It may have been deleted. Go back to the list to pick another arena."
              action={
                <Link href="/admin/fields" className="btn-primary btn-sm">
                  Back to arenas
                </Link>
              }
            />
          </div>
        ) : (
          <FieldForm key={field.id} mode="edit" initial={field} submitLabel="Save changes" onSubmit={save} readOnly={!canManageVenue} />
        )}
      </PageBody>
    </div>
  )
}
