import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import ComboForm from '@/components/booking/ComboForm'
import { getCombo, getField } from '@/utils/data'
import { getPublicSettings } from '@/utils/settings'
import { Field } from '@/types/turf'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Book a combo deal' }

export default async function BookComboPage({ params }: { params: Promise<{ comboId: string }> }) {
  const { comboId } = await params
  const [combo, settings] = await Promise.all([getCombo(comboId), getPublicSettings()])
  if (!combo || !combo.is_active || combo.slots.length === 0) notFound()

  const fields = await Promise.all(combo.slots.map((s) => getField(s.field_id)))
  const unavailable = !settings.combo_offers_enabled || fields.some((f) => !f || f.status !== 'active')

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        {unavailable ? (
          <div className="container-page py-20">
            <div className="card mx-auto max-w-lg p-10 text-center">
              <h1 className="text-2xl font-bold text-slate-900">This combo isn&apos;t available right now</h1>
              <p className="mt-2 text-slate-600">One of its arenas is closed for maintenance. You can still book arenas individually.</p>
              <Link href="/fields" className="btn-primary mt-6">Browse arenas</Link>
            </div>
          </div>
        ) : (
          <ComboForm combo={combo} fields={fields as Field[]} settings={settings} />
        )}
      </main>
      <Footer />
    </div>
  )
}
