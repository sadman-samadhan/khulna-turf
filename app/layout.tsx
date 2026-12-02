import type { Metadata, Viewport } from 'next'
import { Outfit, Inter } from 'next/font/google'
import './globals.css'

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  title: {
    default: 'Khulna Turf — Book Football, Badminton & Swimming in Khulna',
    template: '%s · Khulna Turf',
  },
  description:
    'Book football turf, badminton court and swimming pool slots online at Khulna Turf, Gollamari Link Road, Khulna. Live availability and bKash payment.',
  keywords: ['Khulna Turf', 'football turf Khulna', 'turf booking Khulna', 'badminton court Khulna', 'Gollamari', 'Sonadanga', 'bKash'],
  openGraph: {
    title: 'Khulna Turf — Book your slot online',
    description: 'Live slot availability for football, badminton and swimming in Khulna. Pay a small advance with bKash.',
    type: 'website',
    locale: 'en_BD',
    images: ['/images/hero_turf.jpg'],
  },
}

export const viewport: Viewport = {
  themeColor: '#148a50',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${inter.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-canvas text-ink antialiased">{children}</body>
    </html>
  )
}
