'use client'

import { useState, type SubmitEvent } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowLeft, Eye, EyeOff, Info, Lock, Mail, ShieldCheck } from 'lucide-react'
import { useAdminAuth } from '@/components/admin/AdminAuthProvider'
import { Spinner } from '@/components/admin/ui'

export default function AdminLoginPage() {
  const { login } = useAdminAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg('')
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email address and password.')
      return
    }
    setSubmitting(true)
    const result = await login(email.trim(), password)
    if (!result.success) {
      setErrorMsg(result.error || 'Invalid credentials or unauthorised account.')
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-12">
      <div className="bg-pitch-stripes pointer-events-none absolute inset-0" aria-hidden />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[480px] -translate-x-1/2 rounded-full bg-pitch-200/40 blur-3xl" aria-hidden />

      <Link href="/" className="btn-ghost btn-sm absolute left-4 top-4 sm:left-6 sm:top-6">
        <ArrowLeft className="h-4 w-4" />
        Back to website
      </Link>

      <div className="relative w-full max-w-md animate-fade-up">
        <div className="mb-8 text-center">
          <span className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-pitch-600 font-display text-xl font-bold text-white shadow-lg shadow-pitch-600/30">
            KT
          </span>
          <h1 className="text-2xl font-bold text-slate-900">Khulna Turf admin</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to manage bookings, arenas and payments.</p>
        </div>

        <div className="card p-6 sm:p-8">
          {errorMsg && (
            <div role="alert" className="mb-5 flex animate-fade-in items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label htmlFor="email" className="label">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input pl-10"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="label">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input pl-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary btn-lg w-full">
              {submitting ? (
                <>
                  <Spinner className="h-4 w-4" />
                  Signing in…
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Sign in
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-100">
            <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
            <p>
              Admin accounts are created in <strong>Supabase → Authentication → Users</strong>, and the same email must be listed (and active)
              under <strong>Admin Users</strong> in this panel. Ask the superadmin if you can&apos;t sign in.
            </p>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">Secured by Supabase Auth with role-based access.</p>
      </div>
    </div>
  )
}
