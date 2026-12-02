import Link from 'next/link'
import { Field } from '@/types/turf'
import { ArrowRight, Check, Clock, Wrench } from 'lucide-react'
import { sportMeta } from '@/utils/site'
import { getSlotDuration } from '@/utils/slotGenerator'

export function startingPrice(field: Field) {
  const prices = [field.off_peak_price, field.on_peak_price, field.super_peak_price, field.hourly_rate]
    .map(Number)
    .filter((p) => p > 0)
  return prices.length ? Math.min(...prices) : 0
}

export function durationText(field: Field) {
  const d = getSlotDuration(field)
  return d >= 60 ? `${d / 60} hr${d > 60 ? 's' : ''}` : `${d} min`
}

export default function FieldCard({ field }: { field: Field }) {
  const sport = sportMeta(field.sport_type)
  const available = field.status === 'active'
  const hours = 'Open 24 hours'

  return (
    <article className="card card-hover group flex flex-col overflow-hidden">
      <Link href={`/fields/${field.id}`} className="relative block aspect-[16/10] overflow-hidden bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={field.cover_image_url || '/images/hero_turf.jpg'}
          alt={field.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent" />
        <span className={`absolute left-3 top-3 badge bg-white/95 ${sport.accent} shadow-sm`}>
          {sport.emoji} {sport.label}
        </span>
        {!available && (
          <span className="absolute right-3 top-3 badge-amber bg-white/95">
            <Wrench className="h-3 w-3" /> Under maintenance
          </span>
        )}
        <div className="absolute bottom-3 left-3 rounded-xl bg-white/95 px-3 py-1.5 shadow-sm">
          <span className="text-[11px] text-slate-500">from </span>
          <span className="font-display text-lg font-bold text-slate-900">৳{startingPrice(field).toLocaleString()}</span>
          <span className="text-[11px] text-slate-500"> / {durationText(field)}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-slate-900 transition group-hover:text-pitch-700">
          <Link href={`/fields/${field.id}`}>{field.name}</Link>
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          {field.size && <span>{field.size}</span>}
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" /> {hours}
          </span>
        </div>
        {field.description && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">{field.description}</p>}

        {field.amenities?.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {field.amenities.slice(0, 3).map((a) => (
              <li key={a} className="chip">
                <Check className="h-3 w-3 text-pitch-600" /> {a}
              </li>
            ))}
            {field.amenities.length > 3 && <li className="chip text-slate-400">+{field.amenities.length - 3}</li>}
          </ul>
        )}

        <div className="mt-auto flex gap-2 pt-5">
          <Link href={`/fields/${field.id}`} className="btn-secondary flex-1">
            Details
          </Link>
          {available ? (
            <Link href={`/book/${field.id}`} className="btn-primary flex-[2]">
              Check slots <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <span className="btn-secondary flex-[2] cursor-not-allowed opacity-60">Temporarily closed</span>
          )}
        </div>
      </div>
    </article>
  )
}
