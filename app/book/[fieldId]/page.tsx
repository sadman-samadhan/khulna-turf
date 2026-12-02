import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import BookingForm from '@/components/booking/BookingForm'
import { getField } from '@/utils/data'
import { getPublicSettings } from '@/utils/settings'
import { SITE } from '@/utils/site'
import { Wrench } from 'lucide-react'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ fieldId: string }> }): Promise<Metadata> {
  const { fieldId } = await params
  const field = await getField(fieldId)
  return { title: field ? `Book ${field.name}` : 'Book a slot' }
}

export default async function BookSlotPage({ params }: { params: Promise<{ fieldId: string }> }) {
  const { fieldId } = await params
  const [field, settings] = await Promise.all([getField(fieldId), getPublicSettings()])
  if (!field || field.status === 'inactive') notFound()

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        {field.status === 'active' ? (
          <BookingForm field={field} settings={settings} />
        ) : (
          <div className="container-page py-20">
            <div className="card mx-auto max-w-lg p-10 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <Wrench className="h-7 w-7" />
              </span>
              <h1 className="mt-4 text-2xl font-bold text-slate-900">{field.name} is under maintenance</h1>
              <p className="mt-2 text-slate-600">Online booking is paused for this arena. Call {SITE.phone} for updates.</p>
              <Link href="/fields" className="btn-primary mt-6">See other arenas</Link>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
