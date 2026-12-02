'use client'

import { useState, type ReactNode, type SubmitEvent } from 'react'
import { Building2, CalendarCog, CreditCard, Megaphone, RotateCcw, Save, ShieldAlert, Smartphone } from 'lucide-react'
import AdminHeader from '@/components/admin/AdminHeader'
import { useAdminRole } from '@/components/admin/AdminAuthProvider'
import { adminFetch, errorMessage, useAdminData } from '@/components/admin/api'
import { useToast } from '@/components/admin/Toast'
import { Alert, FormField, PageBody, PasswordInput, SectionCard, SkeletonCards, Spinner, Toggle } from '@/components/admin/ui'
import { TurfSettings } from '@/types/settings'
import { isValidBdPhone } from '@/utils/time'

export default function AdminSettingsPage() {
  const { canManageVenue } = useAdminRole()
  const settingsQuery = useAdminData<TurfSettings>(canManageVenue ? '/api/settings?scope=admin' : null)

  return (
    <div>
      <AdminHeader title="Settings & payments" subtitle="Business details, booking rules and bKash payment configuration." />
      <PageBody className="max-w-4xl">
        {!canManageVenue ? (
          <Alert tone="warning" title="Admins only">
            Settings and payment credentials can only be viewed by admins and superadmins.
          </Alert>
        ) : settingsQuery.error && !settingsQuery.data ? (
          <Alert tone="error" title="Could not load settings">
            {settingsQuery.error}
          </Alert>
        ) : !settingsQuery.data ? (
          <div className="space-y-6">
            <SkeletonCards count={4} className="h-64" />
          </div>
        ) : (
          <SettingsForm initial={settingsQuery.data} />
        )}
      </PageBody>
    </div>
  )
}

type FormState = TurfSettings

function toForm(s: TurfSettings): FormState {
  return { ...s }
}

function SettingsForm({ initial }: { initial: TurfSettings }) {
  const toast = useToast()
  const [saved, setSaved] = useState<FormState>(() => toForm(initial))
  const [form, setForm] = useState<FormState>(() => toForm(initial))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((prev) => ({ ...prev, [key]: value }))
  const dirty = JSON.stringify(form) !== JSON.stringify(saved)

  const merchantReady = !!(form.bkash_app_key && form.bkash_app_secret && form.bkash_username && form.bkash_password)
  const urlOk = (u: string) => !u || /^https?:\/\//i.test(u.trim())

  const errors = {
    site_name: !form.site_name?.trim() ? 'Business name is required.' : '',
    phone: !form.phone?.trim() ? 'A contact number is required.' : '',
    bkash_personal_number:
      form.bkash_personal_enabled && !isValidBdPhone(form.bkash_personal_number) ? 'Enter the 11-digit bKash number customers send money to.' : '',
    bkash_api_url: form.bkash_enabled && !/^https:\/\//i.test(form.bkash_api_url || '') ? 'The bKash API URL must start with https://' : '',
    google_maps_url: !urlOk(form.google_maps_url) ? 'Must start with http:// or https://' : '',
    facebook_url: !urlOk(form.facebook_url) ? 'Must start with http:// or https://' : '',
    payments: !form.bkash_enabled && !form.bkash_personal_enabled && !form.cash_on_arrival_enabled ? 'Enable at least one payment method so customers can book.' : '',
  }
  const err = (k: keyof typeof errors) => (touched ? errors[k] : '')
  const invalid = Object.values(errors).some(Boolean)

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched(true)
    setError('')
    if (invalid) {
      setError('Please fix the highlighted fields.')
      return
    }
    setSaving(true)
    try {
      const updated = await adminFetch<TurfSettings>('/api/settings', {
        method: 'PUT',
        body: form,
      })
      const next = toForm(updated)
      setSaved(next)
      setForm(next)
      setTouched(false)
      toast.success('Settings saved.')
    } catch (err) {
      setError(errorMessage(err, 'Could not save settings.'))
    } finally {
      setSaving(false)
    }
  }

  const text = (key: keyof FormState, label: string, opts: { placeholder?: string; hint?: ReactNode; error?: string; required?: boolean; className?: string; mono?: boolean } = {}) => (
    <FormField label={label} htmlFor={key} hint={opts.hint} error={opts.error} required={opts.required} className={opts.className}>
      <input
        id={key}
        type="text"
        value={String(form[key] ?? '')}
        onChange={(e) => set(key, e.target.value as never)}
        placeholder={opts.placeholder}
        className={`input ${opts.mono ? 'font-mono' : ''}`}
      />
    </FormField>
  )

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <SectionCard title="Business details" description="Shown in the website header, footer and contact page." icon={Building2}>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('site_name', 'Business name', { required: true, error: err('site_name') })}
          {text('site_tagline', 'Tagline')}
          {text('phone', 'Hotline', { required: true, error: err('phone'), placeholder: '01XXX-XXXXXX' })}
          {text('whatsapp', 'WhatsApp')}
          {text('address', 'Address', { className: 'sm:col-span-2' })}
          {text('operating_hours', 'Opening hours text', { placeholder: 'Open 24 hours / 7 days' })}
          {text('facebook_url', 'Facebook page', { error: err('facebook_url'), placeholder: 'https://facebook.com/…' })}
          {text('google_maps_url', 'Google Maps link', { className: 'sm:col-span-2', error: err('google_maps_url'), placeholder: 'https://maps.google.com/…' })}
        </div>
      </SectionCard>

      <SectionCard title="Website banner" description="A short announcement shown at the top of every page. Leave empty to hide it." icon={Megaphone}>
        <FormField label="Banner message" htmlFor="banner_alert">
          <input
            id="banner_alert"
            type="text"
            value={form.banner_alert || ''}
            onChange={(e) => set('banner_alert', e.target.value)}
            placeholder="e.g. Eid special: 20% off all morning slots!"
            className="input"
          />
        </FormField>
      </SectionCard>

      <SectionCard title="Booking rules" icon={CalendarCog}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">How far ahead customers can book</span>
            <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
              <strong>90 days</strong> · 1.5-hour slots, non-stop from 12:00 AM
            </p>
          </div>
          {text('advance_booking_fee_label', 'Advance fee label', {
            hint: 'Shown at checkout. The amount itself is set per arena.',
            placeholder: 'Booking advance fee',
          })}
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Toggle
            checked={form.cash_on_arrival_enabled}
            onChange={(v) => set('cash_on_arrival_enabled', v)}
            label="Allow pay at venue"
            description="Customers can reserve and pay the advance in cash on arrival."
          />
          <Toggle
            checked={form.combo_offers_enabled}
            onChange={(v) => set('combo_offers_enabled', v)}
            label="Show combo packages"
            description="Display combo deals on the website."
          />
        </div>
        <FormField label="General turf rules" htmlFor="field_rules" className="mt-5" hint="Shown on the website and at checkout.">
          <textarea id="field_rules" rows={4} value={form.field_rules || ''} onChange={(e) => set('field_rules', e.target.value)} className="input" />
        </FormField>
      </SectionCard>

      <SectionCard
        title="bKash Send Money"
        description="Customers send the advance to your personal/agent bKash number and enter their TrxID. Staff verify it on the Bookings page."
        icon={Smartphone}
        actions={<Toggle checked={form.bkash_personal_enabled} onChange={(v) => set('bkash_personal_enabled', v)} label={form.bkash_personal_enabled ? 'On' : 'Off'} />}
      >
        <div className={`grid gap-4 sm:grid-cols-2 ${form.bkash_personal_enabled ? '' : 'opacity-60'}`}>
          {text('bkash_personal_number', 'bKash number', { required: form.bkash_personal_enabled, error: err('bkash_personal_number'), placeholder: '01XXXXXXXXX', mono: true })}
          {text('bkash_personal_name', 'Account name')}
          {text('bkash_personal_qr_url', 'QR code image URL', { className: 'sm:col-span-2', hint: 'Optional — shown in the payment dialog.' })}
        </div>
      </SectionCard>

      <SectionCard
        title="bKash payment gateway"
        description="Automatic checkout via the bKash Tokenized (merchant) API."
        icon={CreditCard}
        actions={
          <>
            <span className={merchantReady ? 'badge-green' : 'badge-amber'}>{merchantReady ? 'Credentials set' : 'Not configured'}</span>
            <Toggle checked={form.bkash_enabled} onChange={(v) => set('bkash_enabled', v)} label={form.bkash_enabled ? 'On' : 'Off'} />
          </>
        }
      >
        <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 ring-1 ring-slate-100">
          <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
          These credentials are only ever sent to signed-in admins and never to the public website. Keep them private.
        </div>
        <div className={`grid gap-4 sm:grid-cols-2 ${form.bkash_enabled ? '' : 'opacity-60'}`}>
          {text('bkash_api_url', 'API base URL', {
            className: 'sm:col-span-2',
            error: err('bkash_api_url'),
            mono: true,
            hint: 'Sandbox: https://tokenized.sandbox.bka.sh/v1.2.0-beta — use the live URL from bKash in production.',
          })}
          <FormField label="App key" htmlFor="bkash_app_key">
            <PasswordInput id="bkash_app_key" value={form.bkash_app_key || ''} onChange={(v) => set('bkash_app_key', v)} />
          </FormField>
          <FormField label="App secret" htmlFor="bkash_app_secret">
            <PasswordInput id="bkash_app_secret" value={form.bkash_app_secret || ''} onChange={(v) => set('bkash_app_secret', v)} />
          </FormField>
          <FormField label="Username" htmlFor="bkash_username">
            <PasswordInput id="bkash_username" value={form.bkash_username || ''} onChange={(v) => set('bkash_username', v)} />
          </FormField>
          <FormField label="Password" htmlFor="bkash_password">
            <PasswordInput id="bkash_password" value={form.bkash_password || ''} onChange={(v) => set('bkash_password', v)} autoComplete="new-password" />
          </FormField>
        </div>
        {form.bkash_enabled && !merchantReady && (
          <Alert tone="warning" className="mt-4">
            The gateway is switched on but credentials are missing, so customers won&apos;t see this option until all four are filled in.
          </Alert>
        )}
      </SectionCard>

      {touched && errors.payments && <Alert tone="error">{errors.payments}</Alert>}

      {/* Save bar */}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-slate-200 bg-white/90 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:shadow-[var(--shadow-soft)]">
        {error && (
          <Alert tone="error" className="mb-3" onDismiss={() => setError('')}>
            {error}
          </Alert>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className={`text-sm ${dirty ? 'font-medium text-amber-700' : 'text-slate-500'}`}>{dirty ? 'You have unsaved changes' : 'All changes saved'}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setForm(saved)
                setTouched(false)
                setError('')
              }}
              disabled={!dirty || saving}
              className="btn-ghost"
            >
              <RotateCcw className="h-4 w-4" /> Discard
            </button>
            <button type="submit" disabled={!dirty || saving} className="btn-primary">
              {saving ? <Spinner /> : <Save className="h-4 w-4" />}
              Save settings
            </button>
          </div>
        </div>
      </div>
    </form>
  )
}
