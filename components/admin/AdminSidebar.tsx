'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAdminAuth, useAdminRole, ROLE_LABELS } from '@/components/admin/AdminAuthProvider'
import {
  BarChart3,
  CalendarClock,
  CalendarPlus,
  ClipboardList,
  Clock,
  ExternalLink,
  Flame,
  LayoutDashboard,
  Layers,
  LogOut,
  Settings,
  ShieldCheck,
  Tag,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'

interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  hidden?: boolean
}

export default function AdminSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname()
  const { adminUser, logout } = useAdminAuth()
  const { canManageVenue } = useAdminRole()

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: 'Overview',
      items: [
        { label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
        { label: 'Reports', href: '/admin/reports', icon: BarChart3 },
      ],
    },
    {
      title: 'Bookings',
      items: [
        { label: 'All bookings', href: '/admin/bookings', icon: ClipboardList },
        { label: 'New booking', href: '/admin/bookings/new', icon: CalendarPlus },
        { label: 'Customers', href: '/admin/customers', icon: Users },
      ],
    },
    {
      title: 'Venue',
      items: [
        { label: 'Arenas', href: '/admin/fields', icon: Layers },
        { label: 'Time slots', href: '/admin/slots', icon: Clock },
      ],
    },
    {
      title: 'Promotions',
      items: [
        { label: 'Coupons', href: '/admin/coupons', icon: Tag },
        { label: 'Combo packages', href: '/admin/combos', icon: Flame },
      ],
    },
    {
      title: 'Administration',
      items: [
        { label: 'Settings & payments', href: '/admin/settings', icon: Settings, hidden: !canManageVenue },
        { label: 'Admin users', href: '/admin/users', icon: ShieldCheck },
      ],
    },
  ]

  // The most specific matching link is active (so /admin/bookings/new doesn't also light up "All bookings")
  const allHrefs = groups.flatMap((g) => g.items.map((i) => i.href))
  const activeHref = allHrefs
    .filter((href) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0]

  return (
    <>
      {/* Mobile overlay */}
      <div
        className={`fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm transition-opacity lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:w-64 lg:translate-x-0 ${
          open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
        aria-label="Admin navigation"
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <Link href="/admin" onClick={onClose} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pitch-600 font-display text-sm font-bold text-white shadow-sm shadow-pitch-600/30">
              KT
            </span>
            <span className="leading-tight">
              <span className="block font-display text-[15px] font-bold text-slate-900">Khulna Turf</span>
              <span className="block text-[11px] font-medium text-slate-500">Owner dashboard</span>
            </span>
          </Link>
          <button type="button" onClick={onClose} className="btn-ghost btn-sm px-2 lg:hidden" aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-4">
          <Link href="/admin/bookings/new" onClick={onClose} className="btn-primary w-full">
            <CalendarClock className="h-4 w-4" />
            New counter booking
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((group) => {
            const items = group.items.filter((i) => !i.hidden)
            if (items.length === 0) return null
            return (
              <div key={group.title}>
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.title}</p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const active = item.href === activeHref
                    const Icon = item.icon
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={onClose}
                          aria-current={active ? 'page' : undefined}
                          className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                            active
                              ? 'bg-pitch-50 text-pitch-800 ring-1 ring-pitch-100'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <Icon
                            className={`h-[18px] w-[18px] transition ${active ? 'text-pitch-600' : 'text-slate-400 group-hover:text-slate-600'}`}
                          />
                          {item.label}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </nav>

        {/* Account */}
        <div className="space-y-2 border-t border-slate-100 p-4">
          {adminUser && (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-pitch-100 text-sm font-bold text-pitch-700">
                {(adminUser.name || adminUser.email).charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{adminUser.name || adminUser.email}</p>
                <p className="truncate text-xs text-slate-500">{ROLE_LABELS[adminUser.role]}</p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <span className="flex items-center gap-2">
              <ExternalLink className="h-4 w-4 text-slate-400" />
              View website
            </span>
            <span className="flex items-center gap-1.5 text-xs text-pitch-600">
              <span className="h-1.5 w-1.5 rounded-full bg-pitch-500" />
              Live
            </span>
          </a>
        </div>
      </aside>
    </>
  )
}
