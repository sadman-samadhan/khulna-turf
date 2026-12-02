'use client'

import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react'
import { sportMeta } from '@/utils/site'

export interface GalleryItem {
  src: string
  title: string
  category: string
}

export default function GalleryGrid({ items }: { items: GalleryItem[] }) {
  const categories = ['all', ...Array.from(new Set(items.map((i) => i.category)))]
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState<number | null>(null)
  const visible = filter === 'all' ? items : items.filter((i) => i.category === filter)

  const count = visible.length
  const step = (dir: 1 | -1) => setOpen((i) => (i === null ? i : (i + dir + count) % count))

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      if (e.key === 'ArrowRight') setOpen((i) => (i === null ? i : (i + 1) % count))
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? i : (i - 1 + count) % count))
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [open, count])

  return (
    <>
      <div className="no-scrollbar mb-8 flex gap-2 overflow-x-auto sm:justify-center">
        {categories.map((c) => {
          const meta = sportMeta(c)
          return (
            <button
              key={c}
              type="button"
              onClick={() => setFilter(c)}
              className={`shrink-0 rounded-2xl border px-4 py-2 text-sm font-semibold transition ${
                filter === c ? 'border-pitch-600 bg-pitch-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-pitch-300'
              }`}
            >
              {c === 'all' ? '✨ All photos' : `${meta.emoji} ${meta.label}`}
            </button>
          )
        })}
      </div>

      <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 [&>*]:mb-4">
        {visible.map((item, i) => (
          <button
            key={`${item.src}-${i}`}
            type="button"
            onClick={() => setOpen(i)}
            className="group relative block w-full animate-fade-up overflow-hidden rounded-3xl bg-slate-100 text-left shadow-[var(--shadow-soft)]"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.src}
              alt={item.title}
              loading="lazy"
              className={`w-full object-cover transition duration-700 group-hover:scale-105 ${i % 3 === 0 ? 'aspect-[4/5]' : 'aspect-[4/3]'}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-transparent to-transparent opacity-80 transition group-hover:opacity-100" />
            <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-2 text-white">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-white/80">{sportMeta(item.category).label}</p>
                <p className="font-semibold">{item.title}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 opacity-0 backdrop-blur transition group-hover:opacity-100">
                <Expand className="h-4 w-4" />
              </span>
            </div>
          </button>
        ))}
      </div>

      {open !== null && visible[open] && (
        <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-slate-950/90 p-4" onClick={() => setOpen(null)} role="dialog" aria-modal="true">
          <button type="button" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label="Close" onClick={() => setOpen(null)}>
            <X className="h-6 w-6" />
          </button>
          {visible.length > 1 && (
            <>
              <button type="button" aria-label="Previous" onClick={(e) => { e.stopPropagation(); step(-1) }} className="absolute left-3 rounded-full bg-white/10 p-3 text-white hover:bg-white/20">
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button type="button" aria-label="Next" onClick={(e) => { e.stopPropagation(); step(1) }} className="absolute right-3 rounded-full bg-white/10 p-3 text-white hover:bg-white/20">
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
          <figure className="max-h-full max-w-5xl animate-scale-in" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={visible[open].src} alt={visible[open].title} className="max-h-[80vh] w-auto rounded-2xl object-contain" />
            <figcaption className="mt-3 text-center text-sm text-white/80">
              {visible[open].title} · {open + 1} / {visible.length}
            </figcaption>
          </figure>
        </div>
      )}
    </>
  )
}
