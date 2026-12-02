import type { Metadata } from 'next'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import GalleryGrid, { GalleryItem } from '@/components/GalleryGrid'
import { getFields } from '@/utils/data'
import { ArrowRight, CalendarCheck } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Gallery',
  description: 'Photos of the football turf, badminton court and swimming pool at Khulna Turf.',
}

export default async function GalleryPage() {
  const fields = await getFields()

  // Photos come from each arena's cover + gallery images (managed in the admin panel)
  const seen = new Set<string>()
  const items: GalleryItem[] = []
  for (const f of fields) {
    for (const src of [f.cover_image_url, ...(f.images || [])]) {
      if (src && !seen.has(src)) {
        seen.add(src)
        items.push({ src, title: f.name, category: f.sport_type })
      }
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <section className="container-page py-12 sm:py-16">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="eyebrow">Take a look around</span>
            <h1 className="mt-3 text-4xl font-bold text-slate-900 sm:text-5xl">Gallery</h1>
            <p className="mt-3 text-slate-600">Our playing surfaces and facilities. Tap a photo to view it full size.</p>
          </div>

          {items.length === 0 ? (
            <p className="card p-10 text-center text-slate-500">Photos coming soon.</p>
          ) : (
            <GalleryGrid items={items} />
          )}

          <div className="card mt-14 flex flex-col items-center gap-4 bg-gradient-to-br from-pitch-50 to-white p-8 text-center sm:p-10">
            <h2 className="text-2xl font-bold text-slate-900">Like what you see?</h2>
            <p className="max-w-md text-slate-600">Evening and weekend slots go fast — check what&apos;s free and reserve yours.</p>
            <Link href="/fields" className="btn-primary btn-lg">
              <CalendarCheck className="h-5 w-5" /> Book a slot <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
