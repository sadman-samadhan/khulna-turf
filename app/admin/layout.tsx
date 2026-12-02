import React from 'react'
import { AdminAuthProvider } from '@/components/admin/AdminAuthProvider'
import AdminLayoutContent from '@/components/admin/AdminLayoutContent'

export const metadata = {
  title: 'Khulna Turf Admin Dashboard',
  description: 'Manage fields, slots, bookings, and bKash payments for Khulna Turf.',
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <AdminAuthProvider>
      <AdminLayoutContent>
        {children}
      </AdminLayoutContent>
    </AdminAuthProvider>
  )
}

