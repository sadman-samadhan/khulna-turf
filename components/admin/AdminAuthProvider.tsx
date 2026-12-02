'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AdminUser } from '@/types/turf'
import { ADMIN_UNAUTHORIZED_EVENT } from '@/components/admin/api'

type Role = AdminUser['role']

interface AdminAuthContextType {
  adminUser: AdminUser | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => Promise<void>
  checkAuth: () => Promise<void>
}

const AdminAuthContext = createContext<AdminAuthContextType>({
  adminUser: null,
  isLoading: true,
  login: async () => ({ success: false }),
  logout: async () => {},
  checkAuth: async () => {},
})

async function fetchSession(): Promise<AdminUser | null> {
  try {
    const res = await fetch('/api/auth', { cache: 'no-store' })
    if (!res.ok) return null
    const data = await res.json()
    return data?.authenticated && data.adminUser ? (data.adminUser as AdminUser) : null
  } catch (err) {
    console.error('Auth verification error:', err)
    return null
  }
}

/**
 * The session lives only in Supabase's httpOnly cookies and is verified by the server on every
 * check — nothing is trusted from browser storage.
 */
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()
  const pathname = usePathname()

  const checkAuth = useCallback(async () => {
    const user = await fetchSession()
    setAdminUser(user)
    setIsLoading(false)
  }, [])

  // Initial verification
  useEffect(() => {
    let cancelled = false
    async function verify() {
      const user = await fetchSession()
      if (cancelled) return
      setAdminUser(user)
      setIsLoading(false)
    }
    verify()
    return () => {
      cancelled = true
    }
  }, [])

  // Any admin API answering 401 means the session is gone — re-verify (which redirects if needed)
  useEffect(() => {
    const onUnauthorized = () => {
      void checkAuth()
    }
    window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(ADMIN_UNAUTHORIZED_EVENT, onUnauthorized)
  }, [checkAuth])

  // Route protection
  useEffect(() => {
    if (isLoading) return
    const isLoginPage = pathname === '/admin/login'
    if (!adminUser && !isLoginPage && pathname.startsWith('/admin')) {
      router.replace('/admin/login')
    } else if (adminUser && isLoginPage) {
      router.replace('/admin')
    }
  }, [adminUser, isLoading, pathname, router])

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'login', email, password }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok && data.success && data.adminUser) {
          setAdminUser(data.adminUser)
          router.replace('/admin')
          return { success: true }
        }
        return { success: false, error: data.error || 'Sign-in failed. Please try again.' }
      } catch {
        return { success: false, error: 'Could not reach the server. Check your connection.' }
      }
    },
    [router]
  )

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
    } catch (err) {
      console.error('Logout error:', err)
    } finally {
      setAdminUser(null)
      router.replace('/admin/login')
    }
  }, [router])

  const value = useMemo(() => ({ adminUser, isLoading, login, logout, checkAuth }), [adminUser, isLoading, login, logout, checkAuth])

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>
}

export function useAdminAuth() {
  return useContext(AdminAuthContext)
}

/** Role helpers mirroring the server's checks (the server remains the source of truth). */
export function useAdminRole() {
  const { adminUser } = useAdminAuth()
  const role: Role | null = adminUser?.role ?? null
  return {
    role,
    isSuperadmin: role === 'superadmin',
    /** settings, arenas, slots, coupons, combos */
    canManageVenue: role === 'superadmin' || role === 'admin',
  }
}

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: 'Superadmin',
  admin: 'Admin',
  staff: 'Staff',
}
