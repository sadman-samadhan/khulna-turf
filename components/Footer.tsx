import Link from 'next/link'
import { MapPin, Phone, Clock, MessageCircle, ArrowUpRight } from 'lucide-react'
import { Logo } from '@/components/Navbar'
import { SITE } from '@/utils/site'

function FacebookIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={`${className} fill-current`} viewBox="0 0 24 24" aria-hidden>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  )
}

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="container-page grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Logo />
          <p className="text-sm leading-relaxed text-slate-500">
            A multi-sport venue in {SITE.area}. Check live availability and reserve your slot with a small bKash advance.
          </p>
          <div className="flex gap-2">
            <a href={SITE.facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook" className="btn-secondary !p-2.5">
              <FacebookIcon />
            </a>
            <a href={SITE.whatsappHref} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="btn-secondary !p-2.5">
              <MessageCircle className="h-4 w-4" />
            </a>
            <a href={SITE.mapsUrl} target="_blank" rel="noreferrer" aria-label="Google Maps" className="btn-secondary !p-2.5">
              <MapPin className="h-4 w-4" />
            </a>
          </div>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold text-slate-900">Explore</h3>
          <ul className="space-y-2.5 text-sm text-slate-500">
            <li><Link href="/fields" className="hover:text-pitch-700">All arenas</Link></li>
            <li><Link href="/fields?sport=football" className="hover:text-pitch-700">Football turf</Link></li>
            <li><Link href="/fields?sport=badminton" className="hover:text-pitch-700">Badminton court</Link></li>
            <li><Link href="/fields?sport=swimming" className="hover:text-pitch-700">Swimming pool</Link></li>
            <li><Link href="/gallery" className="hover:text-pitch-700">Gallery</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold text-slate-900">Booking help</h3>
          <ul className="space-y-2.5 text-sm text-slate-500">
            <li>Pay a small advance online, the rest at the counter</li>
            <li>bKash gateway, bKash Send Money or cash</li>
            <li>Please arrive 10 minutes before your slot</li>
            <li><Link href="/contact" className="hover:text-pitch-700">Questions? Contact us</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold text-slate-900">Visit</h3>
          <div className="space-y-3 text-sm text-slate-500">
            <a href={SITE.mapsUrl} target="_blank" rel="noreferrer" className="group flex gap-2.5 hover:text-pitch-700">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-pitch-600" />
              <span>
                {SITE.address}
                <ArrowUpRight className="ml-1 inline h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
              </span>
            </a>
            <a href={SITE.phoneHref} className="flex items-center gap-2.5 font-semibold text-slate-800 hover:text-pitch-700">
              <Phone className="h-4 w-4 text-pitch-600" />
              {SITE.phone}
            </a>
            <p className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-pitch-600" />
              Opening hours vary by arena — see live slots
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100">
        <div className="container-page flex flex-col items-center justify-between gap-3 py-5 text-xs text-slate-400 sm:flex-row">
          <p>© {new Date().getFullYear()} Khulna Turf. All rights reserved.</p>
          <Link href="/admin" className="hover:text-slate-600">Staff login</Link>
        </div>
      </div>
    </footer>
  )
}
