import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="container-page flex flex-1 items-center justify-center py-20">
        <div className="text-center">
          <p className="font-display text-8xl font-bold text-pitch-200">404</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">Off the pitch!</h1>
          <p className="mt-2 text-slate-600">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
          <div className="mt-6 flex justify-center gap-2">
            <Link href="/" className="btn-primary">Go home</Link>
            <Link href="/fields" className="btn-secondary">Browse arenas</Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}
