'use client'

import { useState, type SubmitEvent } from 'react'
import { Info, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { ROLE_LABELS, useAdminAuth, useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, EmptyState, FormField, Modal, PageBody, SkeletonRows, Spinner, Toggle } from '@/components/admin/ui'
import { formatTimestamp } from '@/components/admin/format'
import { AdminUser } from '@/types/turf'

type Role = AdminUser['role']

const ROLE_INFO: Record<Role, { badge: string; description: string }> = {
  superadmin: { badge: 'badge-violet', description: 'Everything, including managing admin users.' },
  admin: { badge: 'badge-green', description: 'Arenas, slots, prices, coupons, combos, settings and bookings.' },
  staff: { badge: 'badge-blue', description: 'Bookings and customers only — ideal for counter staff.' },
}

export default function AdminUsersPage() {
  const toast = useToast()
  const { adminUser } = useAdminAuth()
  const { isSuperadmin } = useAdminRole()
  const usersQuery = useAdminData<AdminUser[]>('/api/admin-users')
  const users = usersQuery.data ?? []
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const isSelf = (u: AdminUser) => u.id === adminUser?.id || u.email.toLowerCase() === adminUser?.email.toLowerCase()

  const update = async (user: AdminUser, changes: Partial<Pick<AdminUser, 'role' | 'is_active'>>, success: string) => {
    setBusy(user.id)
    try {
      const updated = await adminFetch<AdminUser>('/api/admin-users', { method: 'PATCH', body: { id: user.id, ...changes } })
      usersQuery.setData((prev) => (prev ? prev.map((u) => (u.id === user.id ? { ...u, ...updated } : u)) : prev))
      toast.success(success)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (user: AdminUser) => {
    if (!window.confirm(`Remove admin access for ${user.email}? Their Supabase login will no longer open the admin panel.`)) return
    setBusy(user.id)
    try {
      await adminFetch(`/api/admin-users?id=${encodeURIComponent(user.id)}`, { method: 'DELETE' })
      usersQuery.setData((prev) => (prev ? prev.filter((u) => u.id !== user.id) : prev))
      toast.success(`${user.email} removed.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <AdminHeader
        title="Admin users"
        subtitle="Who can sign in to this panel, and what they can do."
        actions={
          isSuperadmin ? (
            <button type="button" onClick={() => setAdding(true)} className="btn-primary">
              <UserPlus className="h-4 w-4" />
              Add admin
            </button>
          ) : undefined
        }
      />

      <PageBody>
        {usersQuery.error && <Alert tone="error">{usersQuery.error}</Alert>}
        {!isSuperadmin && <Alert tone="info">Read-only view. Only a superadmin can add, change or remove admin users.</Alert>}

        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(ROLE_INFO) as Role[]).map((r) => (
            <div key={r} className="card p-4">
              <span className={ROLE_INFO[r].badge}>{ROLE_LABELS[r]}</span>
              <p className="mt-2 text-sm text-slate-600">{ROLE_INFO[r].description}</p>
            </div>
          ))}
        </div>

        <div className="card overflow-hidden">
          {usersQuery.loading && !usersQuery.data ? (
            <SkeletonRows rows={3} cols={4} />
          ) : users.length === 0 ? (
            <EmptyState icon={Users} title="No admin users" />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base min-w-[720px]">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Access</th>
                    <th>Added</th>
                    {isSuperadmin && <th className="text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const self = isSelf(u)
                    const locked = !isSuperadmin || self || busy === u.id
                    return (
                      <tr key={u.id} className={u.is_active ? '' : 'opacity-60'}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-pitch-100 text-sm font-bold text-pitch-700">
                              {(u.name || u.email).charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="flex items-center gap-2 font-medium text-slate-900">
                                {u.name || '—'}
                                {self && <span className="badge-slate">You</span>}
                              </p>
                              <p className="text-xs text-slate-500">{u.email}</p>
                              {!u.auth_user_id && <p className="text-[11px] text-amber-600">Hasn&apos;t signed in yet</p>}
                            </div>
                          </div>
                        </td>
                        <td>
                          {isSuperadmin && !self ? (
                            <select
                              value={u.role}
                              disabled={locked}
                              onChange={(e) => update(u, { role: e.target.value as Role }, `${u.email} is now ${ROLE_LABELS[e.target.value as Role]}.`)}
                              className="input w-auto py-1.5"
                              aria-label={`Role for ${u.email}`}
                            >
                              <option value="superadmin">Superadmin</option>
                              <option value="admin">Admin</option>
                              <option value="staff">Staff</option>
                            </select>
                          ) : (
                            <span className={ROLE_INFO[u.role]?.badge || 'badge-slate'}>{ROLE_LABELS[u.role] || u.role}</span>
                          )}
                        </td>
                        <td>
                          {isSuperadmin && !self ? (
                            <Toggle
                              checked={u.is_active}
                              disabled={locked}
                              onChange={(v) => update(u, { is_active: v }, v ? `${u.email} can sign in again.` : `${u.email} has been deactivated.`)}
                              label={u.is_active ? 'Active' : 'Disabled'}
                            />
                          ) : (
                            <span className={u.is_active ? 'badge-green' : 'badge-slate'}>{u.is_active ? 'Active' : 'Disabled'}</span>
                          )}
                        </td>
                        <td className="text-sm text-slate-500">{formatTimestamp(u.created_at)}</td>
                        {isSuperadmin && (
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => remove(u)}
                              disabled={locked}
                              title={self ? "You can't remove yourself" : 'Remove access'}
                              className="btn-ghost btn-sm px-2 text-rose-600 hover:!bg-rose-50"
                              aria-label={`Remove ${u.email}`}
                            >
                              {busy === u.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-4 w-4" />}
                            </button>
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

        <div className="flex items-start gap-3 rounded-2xl bg-sky-50 p-4 text-sm text-sky-900 ring-1 ring-sky-100">
          <Info className="mt-0.5 h-5 w-5 flex-shrink-0 text-sky-600" />
          <div>
            <p className="font-semibold">How to give someone access</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-sky-800">
              <li>
                Create their login in <strong>Supabase → Authentication → Users</strong> (email + password).
              </li>
              <li>Add the same email here with the right role.</li>
              <li>They can now sign in at /admin/login. Deactivate or remove them here at any time.</li>
            </ol>
          </div>
        </div>
      </PageBody>

      {adding && (
        <AddAdminModal
          onClose={() => setAdding(false)}
          onAdded={(u) => {
            usersQuery.setData((prev) => [...(prev ?? []), u])
            setAdding(false)
            toast.success(`${u.email} added as ${ROLE_LABELS[u.role]}.`)
          }}
        />
      )}
    </div>
  )
}

function AddAdminModal({ onClose, onAdded }: { onClose: () => void; onAdded: (u: AdminUser) => void }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('staff')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)
  const emailError = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'Enter a valid email address.' : ''

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched(true)
    setError('')
    if (emailError) return
    setSaving(true)
    try {
      const created = await adminFetch<AdminUser>('/api/admin-users', { method: 'POST', body: { email: email.trim(), name: name.trim(), role } })
      onAdded(created)
    } catch (err) {
      setError(errorMessage(err, 'Could not add this admin.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={ShieldCheck}
      title="Add admin user"
      description="They also need a Supabase Auth account with the same email."
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" form="add-admin" disabled={saving} className="btn-primary">
            {saving && <Spinner />} Add user
          </button>
        </>
      }
    >
      <form id="add-admin" onSubmit={submit} noValidate className="space-y-4">
        <FormField label="Email" required htmlFor="admin-email" error={touched ? emailError : ''}>
          <input id="admin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="name@example.com" autoFocus />
        </FormField>
        <FormField label="Name" htmlFor="admin-name">
          <input id="admin-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </FormField>
        <div>
          <span className="label">Role</span>
          <div className="space-y-2">
            {(['staff', 'admin', 'superadmin'] as Role[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                aria-pressed={role === r}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                  role === r ? 'border-pitch-500 bg-pitch-50 ring-2 ring-pitch-500/20' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border-2 ${role === r ? 'border-pitch-600' : 'border-slate-300'}`}>
                  {role === r && <span className="h-2 w-2 rounded-full bg-pitch-600" />}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{ROLE_LABELS[r]}</span>
                  <span className="block text-xs text-slate-500">{ROLE_INFO[r].description}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Modal>
  )
}
