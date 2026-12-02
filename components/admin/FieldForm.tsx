'use client'

import { useState, type ReactNode, type SubmitEvent } from 'react'
import { Clock, ImageIcon, Info, ListChecks, Plus, Ruler, Save, Wallet, X } from 'lucide-react'
import { Field, SportType } from '@/types/turf'
import { formatTaka } from '@/utils/time'
import { SLOT_DURATION_MINUTES, SLOT_START_TIMES } from '@/utils/slotGenerator'
import { Alert, FormField, SectionCard, Spinner, parseNumber } from '@/components/admin/ui'

export type FieldPayload = Omit<Field, 'id' | 'created_at' | 'updated_at' | 'tier_settings'>

interface Values {
  name: string
  sport_type: SportType
  status: Field['status']
  display_order: string
  hourly_rate: string
  advance_fee: string
  off_peak_price: string
  on_peak_price: string
  super_peak_price: string
  size: string
  dim_length: string
  dim_width: string
  dim_unit: string
  dim_format: string
  description: string
  rules: string
  cover_image_url: string
  images: string[]
  amenities: string[]
}

const SPORTS: { value: SportType; label: string; emoji: string }[] = [
  { value: 'football', label: 'Football', emoji: '⚽' },
  { value: 'cricket', label: 'Cricket', emoji: '🏏' },
  { value: 'badminton', label: 'Badminton', emoji: '🏸' },
  { value: 'swimming', label: 'Swimming', emoji: '🏊' },
  { value: 'other', label: 'Other', emoji: '🎯' },
]

const PRESETS: Partial<Record<SportType, Partial<Values>>> = {
  football: {
    name: 'Football Arena',
    hourly_rate: '1600',
    advance_fee: '500',
    off_peak_price: '1200',
    on_peak_price: '1600',
    super_peak_price: '2000',
    dim_length: '140',
    dim_width: '85',
    dim_unit: 'ft',
    dim_format: '7-a-side',
    size: '140ft x 85ft (7-a-side)',
    cover_image_url: '/images/hero_turf.jpg',
    images: ['/images/hero_turf.jpg'],
    rules: 'Turf shoes or flat rubber soles only. Metal studs prohibited. Maximum 14 players.',
    description: 'Professional grade 50mm artificial turf with stadium-standard LED floodlights.',
  },
  badminton: {
    name: 'Badminton Court',
    hourly_rate: '800',
    advance_fee: '300',
    off_peak_price: '600',
    on_peak_price: '800',
    super_peak_price: '1000',
    dim_length: '44',
    dim_width: '20',
    dim_unit: 'ft',
    dim_format: 'BWF Standard',
    size: '44ft x 20ft (BWF Standard)',
    cover_image_url: '/images/badminton.jpg',
    images: ['/images/badminton.jpg'],
    rules: 'Non-marking shoes mandatory. Max 4 players per court.',
    description: 'Indoor synthetic court with anti-glare tournament lighting.',
  },
  swimming: {
    name: 'Swimming Pool',
    hourly_rate: '1000',
    advance_fee: '300',
    off_peak_price: '800',
    on_peak_price: '1000',
    super_peak_price: '1200',
    dim_length: '45',
    dim_width: '20',
    dim_unit: 'ft',
    dim_format: 'Depth 4-6ft',
    size: '45ft x 20ft (Depth 4-6ft)',
    cover_image_url: '/images/swimming.jpg',
    images: ['/images/swimming.jpg'],
    rules: 'Swimwear mandatory. Shower before entering. Children must be supervised.',
    description: 'Clean, temperature-monitored pool with lifeguard supervision.',
  },
}

function toValues(f?: Field): Values {
  const base = f?.hourly_rate ?? 0
  return {
    name: f?.name ?? '',
    sport_type: f?.sport_type ?? 'football',
    status: f?.status ?? 'active',
    display_order: String(f?.display_order ?? 0),
    hourly_rate: f ? String(f.hourly_rate ?? '') : '',
    advance_fee: String(f?.advance_fee ?? 500),
    off_peak_price: f ? String(f.off_peak_price ?? Math.round(base * 0.75)) : '',
    on_peak_price: f ? String(f.on_peak_price ?? base) : '',
    super_peak_price: f ? String(f.super_peak_price ?? Math.round(base * 1.25)) : '',
    size: f?.size ?? '',
    dim_length: f?.dimensions?.length ?? '',
    dim_width: f?.dimensions?.width ?? '',
    dim_unit: f?.dimensions?.unit ?? 'ft',
    dim_format: f?.dimensions?.format ?? '',
    description: f?.description ?? '',
    rules: f?.rules ?? '',
    cover_image_url: f?.cover_image_url ?? '',
    images: f?.images ?? [],
    amenities: f?.amenities ?? [],
  }
}

export default function FieldForm({
  initial,
  mode,
  submitLabel,
  onSubmit,
  readOnly = false,
}: {
  initial?: Field
  mode: 'create' | 'edit'
  submitLabel: string
  onSubmit: (payload: FieldPayload) => Promise<string | void>
  readOnly?: boolean
}) {
  const [v, setV] = useState<Values>(() => (mode === 'create' && !initial ? { ...toValues(), ...PRESETS.football } : toValues(initial)))
  const [newImage, setNewImage] = useState('')
  const [newAmenity, setNewAmenity] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [touched, setTouched] = useState(false)

  const set = <K extends keyof Values>(key: K, value: Values[K]) => setV((prev) => ({ ...prev, [key]: value }))

  const setDimension = (key: 'dim_length' | 'dim_width' | 'dim_unit' | 'dim_format', value: string) => {
    setV((prev) => {
      const next = { ...prev, [key]: value }
      if (next.dim_length && next.dim_width) {
        next.size = `${next.dim_length}${next.dim_unit} x ${next.dim_width}${next.dim_unit}${next.dim_format ? ` (${next.dim_format})` : ''}`
      }
      return next
    })
  }

  const applyPreset = (sport: SportType) => {
    setV((prev) => ({ ...prev, sport_type: sport, ...(PRESETS[sport] || {}) }))
  }

  // When the base rate changes on a fresh arena, keep tier prices in step until edited
  const setHourlyRate = (value: string) => {
    setV((prev) => {
      const next = { ...prev, hourly_rate: value }
      const n = parseNumber(value)
      if (mode === 'create' && n !== null && n > 0) {
        const oldBase = parseNumber(prev.hourly_rate) ?? 0
        if (prev.on_peak_price === '' || parseNumber(prev.on_peak_price) === oldBase) next.on_peak_price = String(n)
        if (prev.off_peak_price === '' || parseNumber(prev.off_peak_price) === Math.round(oldBase * 0.75)) next.off_peak_price = String(Math.round(n * 0.75))
        if (prev.super_peak_price === '' || parseNumber(prev.super_peak_price) === Math.round(oldBase * 1.25)) next.super_peak_price = String(Math.round(n * 1.25))
      }
      return next
    })
  }

  /* ---------------- validation ---------------- */

  const num = (s: string) => parseNumber(s)
  const nonNegative = (s: string, label: string, required = true) => {
    const n = num(s)
    if (n === null) return required ? `${label} is required.` : ''
    return n < 0 ? `${label} can't be negative.` : ''
  }

  const errors: Partial<Record<keyof Values, string>> = {
    name: !v.name.trim() ? 'Arena name is required.' : '',
    hourly_rate: !(num(v.hourly_rate)! > 0) ? 'Enter a base rate above 0.' : '',
    advance_fee: nonNegative(v.advance_fee, 'Advance fee'),
    off_peak_price: nonNegative(v.off_peak_price, 'Off-peak price'),
    on_peak_price: nonNegative(v.on_peak_price, 'On-peak price'),
    super_peak_price: nonNegative(v.super_peak_price, 'Super-peak price'),
    display_order: nonNegative(v.display_order, 'Display order', false),
  }
  const hasErrors = Object.values(errors).some(Boolean)
  const err = (key: keyof Values) => (touched ? errors[key] : '')

  /* ---------------- submit ---------------- */

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched(true)
    setSubmitError('')
    if (hasErrors) {
      setSubmitError('Please fix the highlighted fields.')
      return
    }
    setSubmitting(true)
    const result = await onSubmit({
      name: v.name.trim(),
      sport_type: v.sport_type,
      status: v.status,
      display_order: num(v.display_order) ?? 0,
      hourly_rate: num(v.hourly_rate)!,
      advance_fee: num(v.advance_fee)!,
      off_peak_price: num(v.off_peak_price)!,
      on_peak_price: num(v.on_peak_price)!,
      super_peak_price: num(v.super_peak_price)!,
      size: v.size.trim(),
      dimensions: { length: v.dim_length, width: v.dim_width, unit: v.dim_unit, format: v.dim_format },
      description: v.description.trim(),
      rules: v.rules.trim(),
      cover_image_url: v.cover_image_url.trim() || v.images[0] || '',
      images: v.images,
      amenities: v.amenities,
    })
    if (typeof result === 'string' && result) setSubmitError(result)
    setSubmitting(false)
  }

  const addImage = () => {
    const url = newImage.trim()
    if (!url || v.images.includes(url)) return
    setV((prev) => ({ ...prev, images: [...prev.images, url], cover_image_url: prev.cover_image_url || url }))
    setNewImage('')
  }

  const addAmenity = () => {
    const a = newAmenity.trim()
    if (!a || v.amenities.includes(a)) return
    set('amenities', [...v.amenities, a])
    setNewAmenity('')
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <fieldset disabled={readOnly || submitting} className="space-y-6">
        {/* Basics */}
        <SectionCard title="Basics" icon={Info}>
          {mode === 'create' && (
            <div className="mb-5">
              <span className="label">Sport</span>
              <div className="flex flex-wrap gap-2">
                {SPORTS.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => applyPreset(s.value)}
                    aria-pressed={v.sport_type === s.value}
                    className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                      v.sport_type === s.value ? 'border-pitch-500 bg-pitch-50 text-pitch-800 ring-2 ring-pitch-500/20' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {s.emoji} {s.label}
                  </button>
                ))}
              </div>
              <p className="hint">Picking a sport fills in typical prices, slot length and rules — adjust anything below.</p>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Arena name" required htmlFor="name" error={err('name')} className="sm:col-span-2">
              <input id="name" type="text" value={v.name} onChange={(e) => set('name', e.target.value)} className="input" placeholder="e.g. Main Football Turf" />
            </FormField>
            {mode === 'edit' && (
              <FormField label="Sport" htmlFor="sport">
                <select id="sport" value={v.sport_type} onChange={(e) => set('sport_type', e.target.value as SportType)} className="input">
                  {SPORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.emoji} {s.label}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField label="Status" htmlFor="status" hint="Only active arenas can be booked.">
              <select id="status" value={v.status} onChange={(e) => set('status', e.target.value as Field['status'])} className="input">
                <option value="active">Active — open for booking</option>
                <option value="maintenance">Maintenance — temporarily closed</option>
                <option value="inactive">Inactive — hidden from the website</option>
              </select>
            </FormField>
            <FormField label="Display order" htmlFor="order" hint="Lower numbers show first." error={err('display_order')}>
              <input id="order" type="number" min={0} value={v.display_order} onChange={(e) => set('display_order', e.target.value)} className="input" />
            </FormField>
          </div>
        </SectionCard>

        {/* Pricing */}
        <SectionCard title="Pricing" description="Prices are per slot. Peak windows are set on the Time slots page." icon={Wallet}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Base rate (৳)" required htmlFor="rate" error={err('hourly_rate')} hint="Shown as the headline price.">
              <input id="rate" type="number" min={0} value={v.hourly_rate} onChange={(e) => setHourlyRate(e.target.value)} className="input" />
            </FormField>
            <FormField label="Advance to confirm (৳)" required htmlFor="advance" error={err('advance_fee')} hint="Paid online or at the counter. 0 = no advance.">
              <input id="advance" type="number" min={0} value={v.advance_fee} onChange={(e) => set('advance_fee', e.target.value)} className="input" />
            </FormField>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <PriceInput id="off" label="☀️ Off peak" tone="amber" value={v.off_peak_price} onChange={(x) => set('off_peak_price', x)} error={err('off_peak_price')} />
            <PriceInput id="on" label="⚡ On peak" tone="green" value={v.on_peak_price} onChange={(x) => set('on_peak_price', x)} error={err('on_peak_price')} />
            <PriceInput id="super" label="🔥 Super peak" tone="violet" value={v.super_peak_price} onChange={(x) => set('super_peak_price', x)} error={err('super_peak_price')} />
          </div>
        </SectionCard>

        {/* Schedule */}
        <SectionCard title="Schedule" description="Slots are created automatically — nothing to set up." icon={Clock}>
          <p className="text-sm text-slate-600">
            Open 24 hours, every day, in <strong className="text-slate-800">1.5-hour slots</strong> starting at 12:00 AM —{' '}
            <strong className="text-slate-800">{SLOT_START_TIMES.length} slots</strong> per day, bookable up to 90 days ahead.
          </p>
        </SectionCard>

        {/* Size */}
        <SectionCard title="Size & format" icon={Ruler}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <FormField label="Length" htmlFor="len">
              <input id="len" type="text" value={v.dim_length} onChange={(e) => setDimension('dim_length', e.target.value)} className="input" placeholder="140" />
            </FormField>
            <FormField label="Width" htmlFor="wid">
              <input id="wid" type="text" value={v.dim_width} onChange={(e) => setDimension('dim_width', e.target.value)} className="input" placeholder="85" />
            </FormField>
            <FormField label="Unit" htmlFor="unit">
              <select id="unit" value={v.dim_unit} onChange={(e) => setDimension('dim_unit', e.target.value)} className="input">
                <option value="ft">feet</option>
                <option value="m">metres</option>
                <option value="yd">yards</option>
              </select>
            </FormField>
            <FormField label="Format" htmlFor="format">
              <input id="format" type="text" value={v.dim_format} onChange={(e) => setDimension('dim_format', e.target.value)} className="input" placeholder="7-a-side" />
            </FormField>
          </div>
          <FormField label="Size label shown to customers" htmlFor="size" className="mt-4">
            <input id="size" type="text" value={v.size} onChange={(e) => set('size', e.target.value)} className="input" />
          </FormField>
        </SectionCard>

        {/* Description */}
        <SectionCard title="Description & rules" icon={ListChecks}>
          <div className="space-y-4">
            <FormField label="Description" htmlFor="desc">
              <textarea id="desc" rows={3} value={v.description} onChange={(e) => set('description', e.target.value)} className="input" />
            </FormField>
            <FormField label="Arena rules" htmlFor="rules" hint="Shown on the booking page.">
              <textarea id="rules" rows={3} value={v.rules} onChange={(e) => set('rules', e.target.value)} className="input" />
            </FormField>
            <div>
              <span className="label">Amenities</span>
              <div className="flex flex-wrap gap-2">
                {v.amenities.map((a) => (
                  <span key={a} className="chip">
                    {a}
                    <button type="button" onClick={() => set('amenities', v.amenities.filter((x) => x !== a))} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${a}`}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {v.amenities.length === 0 && <span className="text-sm text-slate-400">None yet</span>}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newAmenity}
                  onChange={(e) => setNewAmenity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addAmenity()
                    }
                  }}
                  placeholder="e.g. Floodlights, Changing room"
                  className="input"
                />
                <button type="button" onClick={addAmenity} className="btn-secondary flex-shrink-0">
                  <Plus className="h-4 w-4" /> Add
                </button>
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Images */}
        <SectionCard title="Photos" description="Paste image URLs (e.g. /images/turf.jpg or a full https:// link)." icon={ImageIcon}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {v.images.map((img) => {
              const isCover = img === v.cover_image_url
              return (
                <div key={img} className={`group relative overflow-hidden rounded-xl border bg-slate-100 ${isCover ? 'border-pitch-500 ring-2 ring-pitch-500/20' : 'border-slate-200'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt="" className="aspect-video w-full object-cover" />
                  <div className="flex items-center justify-between gap-1 bg-white px-2 py-1.5">
                    {isCover ? (
                      <span className="text-[11px] font-semibold text-pitch-700">Cover</span>
                    ) : (
                      <button type="button" onClick={() => set('cover_image_url', img)} className="text-[11px] font-semibold text-slate-500 hover:text-pitch-700">
                        Make cover
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setV((prev) => {
                          const images = prev.images.filter((x) => x !== img)
                          return { ...prev, images, cover_image_url: prev.cover_image_url === img ? images[0] || '' : prev.cover_image_url }
                        })
                      }
                      className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Remove image"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
            {v.images.length === 0 && (
              <div className="col-span-full rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No photos yet.</div>
            )}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={newImage}
              onChange={(e) => setNewImage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addImage()
                }
              }}
              placeholder="/images/arena.jpg"
              className="input"
            />
            <button type="button" onClick={addImage} className="btn-secondary flex-shrink-0">
              <Plus className="h-4 w-4" /> Add photo
            </button>
          </div>
        </SectionCard>
      </fieldset>

      {!readOnly && (
        <div className="sticky bottom-0 z-10 -mx-4 border-t border-slate-200 bg-white/90 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:shadow-[var(--shadow-soft)]">
          {submitError && <Alert tone="error" className="mb-3" onDismiss={() => setSubmitError('')}>{submitError}</Alert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              Base {formatTaka(num(v.hourly_rate) ?? 0)} · advance {formatTaka(num(v.advance_fee) ?? 0)} · {SLOT_DURATION_MINUTES} min slots
            </p>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? <Spinner /> : <Save className="h-4 w-4" />}
              {submitLabel}
            </button>
          </div>
        </div>
      )}
    </form>
  )
}

function PriceInput({
  id,
  label,
  tone,
  value,
  onChange,
  error,
}: {
  id: string
  label: ReactNode
  tone: 'amber' | 'green' | 'violet'
  value: string
  onChange: (v: string) => void
  error?: string
}) {
  const toneClass = { amber: 'bg-amber-50/60 ring-amber-100', green: 'bg-pitch-50/60 ring-pitch-100', violet: 'bg-violet-50/60 ring-violet-100' }[tone]
  return (
    <div className={`rounded-xl p-3 ring-1 ${toneClass}`}>
      <FormField label={label} htmlFor={`${id}-price`} error={error}>
        <input id={`${id}-price`} type="number" min={0} value={value} onChange={(e) => onChange(e.target.value)} className="input" />
      </FormField>
    </div>
  )
}
