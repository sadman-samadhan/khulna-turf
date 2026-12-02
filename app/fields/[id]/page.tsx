import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { getField } from '@/utils/data'
import { getSlotDuration } from '@/utils/slotGenerator'
import { formatSlotTime } from '@/utils/time'
import { sportMeta, SITE } from '@/utils/site'
import { durationText, startingPrice } from '@/components/FieldCard'
import { ArrowLeft, ArrowRight, CalendarCheck, Check, Clock, Flame, Info, Phone, Ruler, Sun, Wallet, Zap } from 'lucide-react'

export const dynamic = 'force-dynamic'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const field = await getField(id)
  return field ? { title: field.name, description: field.description } : { title: 'Arena not found' }
}

export default async function FieldDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const field = await getField(id)
  if (!field || field.status === 'inactive') notFound()

  const sport = sportMeta(field.sport_type)
  const bookable = field.status === 'active'
  const gallery = Array.from(new Set([field.cover_image_url, ...(field.images || [])].filter(Boolean))) as string[]
  const ts = field.tier_settings
  const weekendDays = (ts?.super_peak?.weekend_days?.length ? ts.super_peak.weekend_days : [5, 6]).map((d) => DAY_NAMES[d])
  const timeRange = (start?: string, end?: string) => `${formatSlotTime(start || '00:00')} – ${formatSlotTime(end || '24:00')}`

  const tiers = [
    {
      icon: Sun,
      name: 'Off peak',
      when: `Weekdays ${timeRange(ts?.off_peak?.start_time || '06:00', ts?.off_peak?.end_time || '16:00')}`,
      price: Number(field.off_peak_price) || Math.round(Number(field.hourly_rate) * 0.75),
      tone: 'bg-amber-50 text-amber-700 ring-amber-200',
    },
    {
      icon: Zap,
      name: 'On peak',
      when: 'All other times',
      price: Number(field.on_peak_price) || Number(field.hourly_rate),
      tone: 'bg-pitch-50 text-pitch-700 ring-pitch-200',
    },
    {
      icon: Flame,
      name: 'Super peak',
      when: `${weekendDays.join(' & ')} ${timeRange(ts?.super_peak?.start_time || '16:00', ts?.super_peak?.end_time || '24:00')}`,
      price: Number(field.super_peak_price) || Math.round(Number(field.hourly_rate) * 1.25),
      tone: 'bg-violet-50 text-violet-700 ring-violet-200',
    },
  ]

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="container-page flex-1 py-8 sm:py-10">
        <Link href="/fields" className="btn-ghost btn-sm -ml-3 mb-4">
          <ArrowLeft className="h-4 w-4" /> All arenas
        </Link>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl bg-slate-100 shadow-[var(--shadow-soft)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={gallery[0] || '/images/hero_turf.jpg'} alt={field.name} className="aspect-[16/10] w-full object-cover" />
              <span className={`absolute left-4 top-4 badge bg-white/95 ${sport.accent} shadow-sm`}>
                {sport.emoji} {sport.label}
              </span>
            </div>
            {gallery.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {gallery.slice(1, 5).map((img) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={img} src={img} alt="" loading="lazy" className="aspect-square rounded-2xl object-cover" />
                ))}
              </div>
            )}

            <div className="card p-6 sm:p-8">
              <h2 className="text-xl font-semibold text-slate-900">About this arena</h2>
              {field.description && <p className="mt-3 leading-relaxed text-slate-600">{field.description}</p>}
              <dl className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Ruler className="h-3.5 w-3.5" /> Size</dt>
                  <dd className="mt-1 font-semibold text-slate-900">{field.size || '—'}</dd>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Clock className="h-3.5 w-3.5" /> Session</dt>
                  <dd className="mt-1 font-semibold text-slate-900">{getSlotDuration(field)} minutes</dd>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><CalendarCheck className="h-3.5 w-3.5" /> Open</dt>
                  <dd className="mt-1 font-semibold text-slate-900">24 hours, every day</dd>
                </div>
              </dl>
            </div>

            {field.amenities?.length > 0 && (
              <div className="card p-6 sm:p-8">
                <h2 className="text-xl font-semibold text-slate-900">Facilities</h2>
                <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {field.amenities.map((a) => (
                    <li key={a} className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3 text-sm text-slate-700">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-pitch-100 text-pitch-700">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {field.rules && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                <p className="flex items-center gap-2 font-semibold"><Info className="h-4 w-4" /> Ground rules</p>
                <p className="mt-1.5 leading-relaxed">{field.rules}</p>
              </div>
            )}
          </div>

          <aside className="lg:col-span-5">
            <div className="card sticky top-24 space-y-6 p-6 sm:p-8">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{field.name}</h1>
                <p className="mt-1 text-sm text-slate-500">
                  From <span className="font-semibold text-slate-900">৳{startingPrice(field).toLocaleString()}</span> per {durationText(field)} session
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-semibold text-slate-800">Pricing per session</p>
                {tiers.map(({ icon: Icon, name, when, price, tone }) => (
                  <div key={name} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3">
                    <div className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ring-1 ${tone}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{name}</p>
                        <p className="text-xs text-slate-500">{when}</p>
                      </div>
                    </div>
                    <span className="font-display text-lg font-bold text-slate-900">৳{price.toLocaleString()}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-pitch-50 p-4 text-sm text-pitch-900">
                <Wallet className="h-5 w-5 shrink-0 text-pitch-600" />
                <span>
                  Reserve with a <strong>৳{Number(field.advance_fee ?? 0).toLocaleString()}</strong> advance. Pay the rest at the counter.
                </span>
              </div>

              {bookable ? (
                <Link href={`/book/${field.id}`} className="btn-primary btn-lg w-full">
                  <CalendarCheck className="h-5 w-5" /> See free slots <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <div className="rounded-2xl bg-amber-50 p-4 text-center text-sm font-medium text-amber-800">
                  This arena is under maintenance and not taking online bookings right now.
                </div>
              )}

              <a href={SITE.phoneHref} className="btn-ghost w-full">
                <Phone className="h-4 w-4" /> Tournament or group booking? Call {SITE.phone}
              </a>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  )
}
