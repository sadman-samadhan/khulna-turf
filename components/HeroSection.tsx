'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CalendarCheck, MapPin, ShieldCheck, Wallet, Zap } from 'lucide-react'
import { Field } from '@/types/turf'
import { sportMeta, SITE } from '@/utils/site'

export default function HeroSection({ fields }: { fields: Field[] }) {
  const bookable = fields.filter((f) => f.status === 'active')
  const sports = Array.from(new Set(bookable.map((f) => f.sport_type)))
  const [sport, setSport] = useState<string>(sports[0] || 'football')
  const target = bookable.filter((f) => f.sport_type === sport)
  const href = target.length === 1 ? `/book/${target[0].id}` : `/fields?sport=${sport}`

  return (
    <section className="relative overflow-hidden">
      <div className="bg-pitch-stripes absolute inset-0 -z-10" />
      <div className="absolute -right-32 -top-32 -z-10 h-[480px] w-[480px] rounded-full bg-pitch-200/50 blur-3xl" />
      <div className="absolute -bottom-40 -left-24 -z-10 h-[380px] w-[380px] rounded-full bg-lime-200/40 blur-3xl" />

      <div className="container-page grid items-center gap-12 py-14 lg:grid-cols-2 lg:py-20">
        <div className="animate-fade-up">
          <span className="eyebrow">
            <MapPin className="h-3.5 w-3.5" /> {SITE.area}
          </span>
          <h1 className="mt-5 text-4xl font-bold leading-[1.05] text-slate-900 sm:text-5xl lg:text-6xl">
            Your next match,
            <span className="relative mx-2 inline-block text-pitch-600">
              booked
              <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 12" fill="none" aria-hidden>
                <path d="M2 9c40-6 120-8 196-3" stroke="currentColor" strokeWidth="4" strokeLinecap="round" className="text-lime-400" />
              </svg>
            </span>
            in a minute.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
            See which slots are free right now, pick your time and lock it in with a small bKash advance. Pay the rest at the
            counter on match day.
          </p>

          {/* Quick booking */}
          <div className="card mt-8 max-w-xl p-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="no-scrollbar flex flex-1 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
                {(sports.length ? sports : ['football']).map((s) => {
                  const meta = sportMeta(s)
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSport(s)}
                      className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                        sport === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span>{meta.emoji}</span> {meta.label}
                    </button>
                  )
                })}
              </div>
              <Link href={href} className="btn-primary btn-lg !py-3">
                <CalendarCheck className="h-5 w-5" />
                See free slots
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <dl className="mt-8 grid max-w-xl grid-cols-3 gap-4">
            {[
              { icon: Zap, title: 'Live slots', text: 'Real-time availability' },
              { icon: Wallet, title: 'Small advance', text: 'Rest paid at counter' },
              { icon: ShieldCheck, title: 'Instant receipt', text: 'Share on WhatsApp' },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex flex-col gap-1.5">
                <dt className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pitch-100 text-pitch-700">
                    <Icon className="h-4 w-4" />
                  </span>
                  {title}
                </dt>
                <dd className="text-xs text-slate-500">{text}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative animate-fade-up [animation-delay:150ms]">
          <div className="relative overflow-hidden rounded-[2rem] border border-white shadow-[var(--shadow-lift)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/hero_turf.jpg" alt="The football turf at Khulna Turf" className="aspect-[4/5] w-full object-cover sm:aspect-[5/4] lg:aspect-[4/5]" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent" />
            <div className="absolute inset-x-5 bottom-5 flex items-center justify-between rounded-2xl bg-white/95 p-4 shadow-lg backdrop-blur">
              <div>
                <p className="text-xs font-medium text-slate-500">Arenas open for booking</p>
                <p className="font-display text-xl font-bold text-slate-900">{bookable.length || '—'} arena{bookable.length === 1 ? '' : 's'}</p>
              </div>
              <div className="flex -space-x-2">
                {sports.map((s) => (
                  <span key={s} className="flex h-10 w-10 items-center justify-center rounded-full bg-pitch-50 text-lg ring-2 ring-white">
                    {sportMeta(s).emoji}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="absolute -left-6 top-10 hidden animate-float rounded-2xl bg-white p-3 shadow-lg sm:block">
            <p className="text-[11px] font-medium text-slate-500">Pay advance with</p>
            <p className="font-display text-base font-bold text-[#e2136e]">bKash</p>
          </div>
        </div>
      </div>
    </section>
  )
}
