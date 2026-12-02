'use client'

import { useState } from 'react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { ArrowUpRight, Clock, MapPin, MessageCircle, Phone, Send } from 'lucide-react'
import { SITE } from '@/utils/site'

function FacebookIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={`${className} fill-current`} viewBox="0 0 24 24" aria-hidden>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  )
}

const TOPICS = ['Slot booking', 'Tournament / group booking', 'Corporate event', 'Payment issue', 'Other']

export default function ContactPage() {
  const [name, setName] = useState('')
  const [topic, setTopic] = useState(TOPICS[0])
  const [message, setMessage] = useState('')

  // There is no inbox behind this site, so the form opens WhatsApp with the message ready to send
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const text = `Hi Khulna Turf! I'm ${name.trim()}.\nTopic: ${topic}\n\n${message.trim()}`
    window.open(`${SITE.whatsappHref}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const cards = [
    { icon: Phone, title: 'Call us', text: SITE.phone, href: SITE.phoneHref, cta: 'Call now' },
    { icon: MessageCircle, title: 'WhatsApp', text: 'Quick replies for bookings & questions', href: SITE.whatsappHref, cta: 'Open chat' },
    { icon: MapPin, title: 'Visit', text: SITE.address, href: SITE.mapsUrl, cta: 'Directions' },
    { icon: FacebookIcon, title: 'Facebook', text: 'Updates, offers and match photos', href: SITE.facebookUrl, cta: 'Follow' },
  ]

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <section className="container-page py-12 sm:py-16">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="eyebrow">We&apos;re here to help</span>
            <h1 className="mt-3 text-4xl font-bold text-slate-900 sm:text-5xl">Get in touch</h1>
            <p className="mt-3 text-slate-600">Questions about a booking, a tournament or a group event? Reach us the way that suits you.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(({ icon: Icon, title, text, href, cta }, i) => (
              <a
                key={title}
                href={href}
                target={href.startsWith('http') ? '_blank' : undefined}
                rel="noreferrer"
                className="card card-hover group flex animate-fade-up flex-col p-5"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pitch-50 text-pitch-700 ring-1 ring-pitch-200 transition group-hover:bg-pitch-600 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-4 font-semibold text-slate-900">{title}</h2>
                <p className="mt-1 flex-1 text-sm text-slate-600">{text}</p>
                <span className="mt-4 flex items-center gap-1 text-sm font-semibold text-pitch-700">
                  {cta} <ArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </a>
            ))}
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-5">
            <form onSubmit={handleSubmit} className="card space-y-4 p-6 sm:p-8 lg:col-span-2">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Send a message</h2>
                <p className="mt-1 text-sm text-slate-500">This opens WhatsApp with your message ready to send.</p>
              </div>
              <div>
                <label className="label" htmlFor="c-name">Your name</label>
                <input id="c-name" required value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="e.g. Asif Mahmud" />
              </div>
              <div>
                <label className="label" htmlFor="c-topic">Topic</label>
                <select id="c-topic" value={topic} onChange={(e) => setTopic(e.target.value)} className="input">
                  {TOPICS.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="c-msg">Message</label>
                <textarea id="c-msg" required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="input resize-none" placeholder="Date, time, number of players…" />
              </div>
              <button type="submit" className="btn-primary w-full">
                <Send className="h-4 w-4" /> Continue in WhatsApp
              </button>
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" /> For the fastest booking, use the online slot picker.
              </p>
            </form>

            <div className="card min-h-[360px] overflow-hidden lg:col-span-3">
              <iframe title="Khulna Turf location" src={SITE.mapsEmbedUrl} className="h-full min-h-[360px] w-full border-0" loading="lazy" allowFullScreen />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
