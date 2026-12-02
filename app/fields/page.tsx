import Link from 'next/link'
import type { Metadata } from 'next'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import FieldCard from '@/components/FieldCard'
import Reveal from '@/components/Reveal'
import { getFields } from '@/utils/data'
import { sportMeta, SITE } from '@/utils/site'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Arenas & live slots',
  description: 'Football turf, badminton court and swimming pool at Khulna Turf — check live availability and prices.',
}

export default async function FieldsPage({ searchParams }: { searchParams: Promise<{ sport?: string }> }) {
  const { sport = 'all' } = await searchParams
  const fields = await getFields()
  const sports = Array.from(new Set(fields.map((f) => f.sport_type)))
  const visible = sport === 'all' ? fields : fields.filter((f) => f.sport_type === sport)

  const tabs = [{ key: 'all', label: 'All arenas', emoji: '✨', count: fields.length }].concat(
    sports.map((s) => ({ key: s, label: sportMeta(s).label, emoji: sportMeta(s).emoji, count: fields.filter((f) => f.sport_type === s).length }))
  )

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <section className="bg-pitch-stripes border-b border-slate-200">
          <div className="container-page py-12 text-center sm:py-16">
            <span className="eyebrow">Live availability</span>
            <h1 className="mt-3 text-4xl font-bold text-slate-900 sm:text-5xl">Arenas & courts</h1>
            <p className="mx-auto mt-3 max-w-xl text-slate-600">
              Choose an arena to see its free slots, session length and peak / off-peak prices.
            </p>

            <nav className="no-scrollbar mx-auto mt-8 flex max-w-full gap-2 overflow-x-auto pb-1 sm:justify-center" aria-label="Filter by sport">
              {tabs.map((t) => {
                const active = sport === t.key
                return (
                  <Link
                    key={t.key}
                    href={t.key === 'all' ? '/fields' : `/fields?sport=${t.key}`}
                    scroll={false}
                    className={`flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${
                      active
                        ? 'border-pitch-600 bg-pitch-600 text-white shadow-md shadow-pitch-600/20'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-pitch-300 hover:text-slate-900'
                    }`}
                  >
                    <span>{t.emoji}</span>
                    {t.label}
                    <span className={`rounded-full px-1.5 text-xs ${active ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{t.count}</span>
                  </Link>
                )
              })}
            </nav>
          </div>
        </section>

        <section className="container-page py-12">
          {visible.length === 0 ? (
            <div className="card mx-auto max-w-lg p-10 text-center">
              <p className="text-slate-600">No arenas found for this sport.</p>
              <p className="mt-1 text-sm text-slate-500">Call {SITE.phone} for help with your booking.</p>
              <Link href="/fields" className="btn-secondary mt-5">Show all arenas</Link>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {visible.map((field, i) => (
                <Reveal key={field.id} delay={i * 70}>
                  <FieldCard field={field} />
                </Reveal>
              ))}
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  )
}
