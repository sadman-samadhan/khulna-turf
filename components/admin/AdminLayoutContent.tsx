'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu } from 'lucide-react'
import AdminSidebar from '@/components/admin/AdminSidebar'
import { useAdminAuth } from '@/components/admin/AdminAuthProvider'
import { ToastProvider } from '@/components/admin/Toast'
import { Spinner } from '@/components/admin/ui'

export default function AdminLayoutContent({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { adminUser, isLoading } = useAdminAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const isLoginPage = pathname === '/admin/login'

  // Close the drawer with Escape
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  if (isLoginPage) {
    return <>{children}</>
  }

  if (isLoading || !adminUser) {
    // Nothing from the admin area renders until the server has confirmed the session.
    // When there is no session the provider is already redirecting to /admin/login.
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-canvas text-slate-500">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pitch-600 font-display font-bold text-white shadow-lg shadow-pitch-600/25">
          KT
        </span>
        <span className="flex items-center gap-2 text-sm font-medium">
          <Spinner className="h-4 w-4 text-pitch-600" />
          {isLoading ? 'Verifying admin access…' : 'Redirecting to sign in…'}
        </span>
      </div>
    )
  }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-canvas text-slate-900">
        <AdminSidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

        {/* Mobile top bar */}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setMenuOpen(true)} className="btn-ghost btn-sm -ml-2 px-2" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/admin" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-pitch-600 font-display text-xs font-bold text-white">KT</span>
            <span className="font-display text-sm font-bold text-slate-900">Khulna Turf</span>
          </Link>
          <span className="w-9" />
        </div>

        <div className="flex min-w-0 flex-col lg:pl-64">{children}</div>
      </div>
    </ToastProvider>
  )
}
