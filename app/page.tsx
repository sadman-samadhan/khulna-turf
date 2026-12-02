import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import HeroSection from '@/components/HeroSection'
import FieldCard from '@/components/FieldCard'
import Reveal from '@/components/Reveal'
import { getCombos, getFields } from '@/utils/data'
import { getPublicSettings } from '@/utils/settings'
import { SITE, sportMeta } from '@/utils/site'
import {
  ArrowRight,
  CalendarSearch,
  ChevronDown,
  Clock,
  CreditCard,
  Megaphone,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
  Star,
  Timer,
  Trophy,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [fields, combos, settings] = await Promise.all([getFields(), getCombos(), getPublicSettings()])
  const fieldById = new Map(fields.map((f) => [f.id, f]))
  const showCombos = settings.combo_offers_enabled && combos.length > 0

  const faqs = [
    {
      q: 'How does online booking work?',
      a: 'Choose an arena, pick a date and one or more free time slots, then pay the booking advance. Your slot is reserved instantly and you get a receipt you can share on WhatsApp.',
    },
    {
      q: 'How much do I pay now?',
      a: 'Only the advance shown at checkout (it varies by arena). The remaining amount is paid in cash at the counter on match day.',
    },
    {
      q: 'Which payment methods are accepted?',
      a: 'bKash online payment, bKash Send Money (enter your TrxID and we verify it), or cash at the venue — whichever options the venue has enabled.',
    },
    {
      q: 'What if my bKash payment fails?',
      a: 'Your slot is held for 15 minutes while you pay. If the payment is cancelled or fails, the slot is released automatically and you are not charged.',
    },
    {
      q: 'When should I arrive?',
      a: 'Please arrive about 10 minutes before your slot starts so you can change and warm up. Each arena has its own ground rules shown on its page.',
    },
  ]

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      {settings.banner_alert && (
        <div className="bg-amber-50 text-amber-900">
          <div className="container-page flex items-center gap-2 py-2.5 text-sm">
            <Megaphone className="h-4 w-4 shrink-0" />
            <span>{settings.banner_alert}</span>
          </div>
        </div>
      )}

      <main className="flex-1">
        <HeroSection fields={fields} />

        {/* Arenas */}
        <section id="arenas" className="py-16 sm:py-20">
          <div className="container-page">
            <Reveal className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <span className="eyebrow">
                  <Trophy className="h-3.5 w-3.5" /> Our arenas
                </span>
                <h2 className="section-title mt-3">Pick your game</h2>
                <p className="mt-2 max-w-xl text-slate-600">
                  Each arena shows live availability, its own slot length and peak / off-peak pricing.
                </p>
              </div>
              <Link href="/fields" className="btn-secondary self-start md:self-auto">
                View all arenas <ArrowRight className="h-4 w-4" />
              </Link>
            </Reveal>

            {fields.length === 0 ? (
              <div className="card p-10 text-center text-slate-500">Arenas will appear here soon. Call {SITE.phone} to book.</div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {fields.map((field, i) => (
                  <Reveal key={field.id} delay={i * 80}>
                    <FieldCard field={field} />
                  </Reveal>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Combos */}
        {showCombos && (
          <section className="relative overflow-hidden bg-pitch-950 py-16 text-white sm:py-20">
            <div className="absolute -right-20 top-0 h-80 w-80 rounded-full bg-pitch-600/30 blur-3xl" />
            <div className="container-page relative">
              <Reveal className="mb-10 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-lime-300 ring-1 ring-white/15">
                  <Sparkles className="h-3.5 w-3.5" /> Combo deals
                </span>
                <h2 className="mt-3 text-3xl font-bold sm:text-4xl">More play, better price</h2>
                <p className="mt-2 text-pitch-100/80">Bundle activities on the same day and save.</p>
              </Reveal>

              <div className="grid gap-6 md:grid-cols-2">
                {combos.map((combo, i) => {
                  const savings = Number(combo.original_price) - Number(combo.combo_price)
                  return (
                    <Reveal key={combo.id} delay={i * 100}>
                      <div className="group flex h-full flex-col rounded-3xl bg-white p-6 text-slate-900 shadow-xl transition hover:-translate-y-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex gap-1.5">
                            {combo.slots.map((s, idx) => (
                              <span key={idx} className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pitch-50 text-xl">
                                {sportMeta(fieldById.get(s.field_id)?.sport_type).emoji}
                              </span>
                            ))}
                          </div>
                          {savings > 0 && <span className="badge bg-lime-300 text-pitch-950">Save ৳{savings.toLocaleString()}</span>}
                        </div>
                        <h3 className="mt-4 text-xl font-semibold">{combo.name}</h3>
                        {combo.description && <p className="mt-2 text-sm leading-relaxed text-slate-600">{combo.description}</p>}
                        <ul className="mt-4 space-y-2 border-y border-slate-100 py-4 text-sm">
                          {combo.slots.map((s, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-3">
                              <span className="text-slate-700">{s.label || fieldById.get(s.field_id)?.name}</span>
                              <span className="flex items-center gap-1 text-xs text-slate-400">
                                <Timer className="h-3.5 w-3.5" /> {s.duration_minutes} min
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                          <div>
                            <span className="text-sm text-slate-400 line-through">৳{Number(combo.original_price).toLocaleString()}</span>
                            <p className="font-display text-3xl font-bold text-pitch-700">৳{Number(combo.combo_price).toLocaleString()}</p>
                            <p className="text-xs text-slate-500">Advance ৳{Number(combo.advance_fee ?? 0).toLocaleString()}</p>
                          </div>
                          <Link href={`/book/combo/${combo.id}`} className="btn-primary">
                            Book combo <ArrowRight className="h-4 w-4" />
                          </Link>
                        </div>
                      </div>
                    </Reveal>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {/* How it works */}
        <section className="py-16 sm:py-20">
          <div className="container-page">
            <Reveal className="mx-auto mb-12 max-w-2xl text-center">
              <span className="eyebrow">Simple & fast</span>
              <h2 className="section-title mt-3">Booked in three steps</h2>
            </Reveal>
            <div className="relative grid gap-6 md:grid-cols-3">
              <div className="absolute left-[16%] right-[16%] top-10 hidden h-px border-t-2 border-dashed border-pitch-200 md:block" />
              {[
                { icon: CalendarSearch, title: 'Pick a date & time', text: 'Browse live slots for up to six months ahead. Peak and off-peak prices are shown up front.' },
                { icon: CreditCard, title: 'Pay a small advance', text: 'Use bKash online, bKash Send Money or choose cash where available. Coupons apply instantly.' },
                { icon: Trophy, title: 'Show up & play', text: 'Get your receipt right away. Pay the remaining amount at the counter on match day.' },
              ].map(({ icon: Icon, title, text }, i) => (
                <Reveal key={title} delay={i * 120}>
                  <div className="card relative h-full p-6 text-center">
                    <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-pitch-500 to-pitch-700 text-white shadow-lg shadow-pitch-600/25">
                      <Icon className="h-8 w-8" />
                    </span>
                    <span className="absolute right-5 top-5 font-display text-4xl font-bold text-slate-100">0{i + 1}</span>
                    <h3 className="mt-5 text-lg font-semibold text-slate-900">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <div className="mt-10 text-center">
              <Link href="/fields" className="btn-primary btn-lg">
                Start booking <ArrowRight className="h-5 w-5" />
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ + reviews */}
        <section className="border-y border-slate-200 bg-white py-16 sm:py-20">
          <div className="container-page grid gap-12 lg:grid-cols-5">
            <Reveal className="lg:col-span-2">
              <span className="eyebrow">Good to know</span>
              <h2 className="section-title mt-3">Questions, answered</h2>
              <p className="mt-3 text-slate-600">Still unsure? Message us on WhatsApp or give us a call — we&apos;re happy to help.</p>
              <div className="mt-6 flex flex-wrap gap-2">
                <a href={SITE.whatsappHref} target="_blank" rel="noreferrer" className="btn-primary">
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
                <a href={SITE.phoneHref} className="btn-secondary">
                  <Phone className="h-4 w-4" /> {SITE.phone}
                </a>
              </div>
              <div className="card mt-8 bg-gradient-to-br from-amber-50 to-white p-5">
                <div className="flex items-center gap-1 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <p className="mt-2 text-sm text-slate-700">Played with us? Read what other players say — or leave your own review.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={SITE.mapsUrl} target="_blank" rel="noreferrer" className="btn-secondary btn-sm">
                    Google reviews
                  </a>
                  <a href={SITE.facebookUrl} target="_blank" rel="noreferrer" className="btn-secondary btn-sm">
                    Facebook page
                  </a>
                </div>
              </div>
            </Reveal>

            <div className="space-y-3 lg:col-span-3">
              {faqs.map((f, i) => (
                <Reveal key={f.q} delay={i * 60}>
                  <details className="card group p-0 open:shadow-[var(--shadow-lift)]" open={i === 0}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180 group-open:text-pitch-600" />
                    </summary>
                    <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{f.a}</p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Location */}
        <section className="py-16 sm:py-20">
          <div className="container-page">
            <Reveal>
              <div className="card grid overflow-hidden lg:grid-cols-5">
                <div className="space-y-5 p-8 lg:col-span-2 lg:p-10">
                  <span className="eyebrow">
                    <MapPin className="h-3.5 w-3.5" /> Find us
                  </span>
                  <h2 className="section-title">Right on Gollamari Link Road</h2>
                  <p className="text-slate-600">{SITE.address}</p>
                  <ul className="space-y-3 text-sm text-slate-600">
                    <li className="flex items-center gap-2.5">
                      <Phone className="h-4 w-4 text-pitch-600" />
                      <a href={SITE.phoneHref} className="font-semibold text-slate-900 hover:text-pitch-700">{SITE.phone}</a>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Clock className="h-4 w-4 text-pitch-600" />
                      {settings.operating_hours || 'See live slots for opening hours'}
                    </li>
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    <a href={SITE.mapsUrl} target="_blank" rel="noreferrer" className="btn-primary">
                      Get directions <ArrowRight className="h-4 w-4" />
                    </a>
                    <Link href="/contact" className="btn-secondary">Contact</Link>
                  </div>
                </div>
                <div className="min-h-[320px] bg-slate-100 lg:col-span-3">
                  <iframe title="Khulna Turf on Google Maps" src={SITE.mapsEmbedUrl} className="h-full min-h-[320px] w-full border-0" loading="lazy" />
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
