'use client'

import { useRouter } from 'next/navigation'
import AdminHeader from '@/components/admin/AdminHeader'
import FieldForm, { type FieldPayload } from '@/components/admin/FieldForm'
import { useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, PageBody } from '@/components/admin/ui'
import { Field } from '@/types/turf'

export default function NewFieldPage() {
  const router = useRouter()
  const toast = useToast()
  const { canManageVenue } = useAdminRole()

  const create = async (payload: FieldPayload) => {
    try {
      const field = await adminFetch<Field>('/api/fields', { method: 'POST', body: payload })
      toast.success(`${field.name} created. Its slots are generated automatically.`)
      router.push('/admin/fields')
    } catch (err) {
      return errorMessage(err, 'Could not create the arena.')
    }
  }

  return (
    <div>
      <AdminHeader
        title="Add arena"
        subtitle="Set up a new pitch, court or pool. Its booking schedule is created automatically from the hours and prices below."
        back={{ href: '/admin/fields', label: 'Arenas' }}
      />
      <PageBody className="max-w-4xl">
        {canManageVenue ? (
          <FieldForm mode="create" submitLabel="Create arena" onSubmit={create} />
        ) : (
          <Alert tone="warning" title="Admins only">
            Only admins and superadmins can add arenas.
          </Alert>
        )}
      </PageBody>
    </div>
  )
}
