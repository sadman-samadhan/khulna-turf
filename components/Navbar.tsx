'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarCheck, Menu, Phone, X, MapPin } from 'lucide-react'
import { SITE } from '@/utils/site'

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/fields', label: 'Arenas' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/contact', label: 'Contact' },
]

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-pitch-500 to-pitch-700 text-white shadow-md shadow-pitch-700/25">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M12 5v14" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block font-display text-lg font-bold tracking-tight text-slate-900">Khulna Turf</span>
          <span className="block text-[11px] font-medium text-slate-500">Play · Book · Repeat</span>
        </span>
      )}
    </span>
  )
}

export default function Navbar() {
  const pathname = usePathname()
  // The menu is tied to the path it was opened on, so navigating closes it
  const [openOnPath, setOpenOnPath] = useState<string | null>(null)
  const open = openOnPath === pathname
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-300 ${
        scrolled ? 'border-b border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-xl' : 'bg-canvas/70 backdrop-blur'
      }`}
    >
      <div className="hidden border-b border-slate-200/60 bg-pitch-950 text-pitch-100 sm:block">
        <div className="container-page flex h-9 items-center justify-between text-xs">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-pitch-300" />
            {SITE.address}
          </span>
          <a href={SITE.phoneHref} className="flex items-center gap-1.5 font-semibold text-white hover:text-pitch-200">
            <Phone className="h-3.5 w-3.5" />
            {SITE.phone}
          </a>
        </div>
      </div>

      <nav className="container-page flex h-16 items-center justify-between">
        <Link href="/" aria-label="Khulna Turf home" className="transition hover:opacity-90">
          <Logo />
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`relative rounded-xl px-4 py-2 text-sm font-medium transition ${
                isActive(l.href) ? 'text-pitch-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {l.label}
              {isActive(l.href) && <span className="absolute inset-x-4 -bottom-0.5 h-0.5 rounded-full bg-pitch-600" />}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Link href="/fields" className="btn-primary hidden sm:inline-flex">
            <CalendarCheck className="h-4 w-4" />
            Book a slot
          </Link>
          <button
            type="button"
            onClick={() => setOpenOnPath(open ? null : pathname)}
            className="btn-ghost !p-2 md:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="animate-fade-in border-t border-slate-200 bg-white md:hidden">
          <div className="container-page space-y-1 py-4">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`block rounded-xl px-4 py-3 text-base font-medium ${
                  isActive(l.href) ? 'bg-pitch-50 text-pitch-700' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {l.label}
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-3">
              <a href={SITE.phoneHref} className="btn-secondary">
                <Phone className="h-4 w-4" /> Call
              </a>
              <Link href="/fields" className="btn-primary">
                <CalendarCheck className="h-4 w-4" /> Book
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
