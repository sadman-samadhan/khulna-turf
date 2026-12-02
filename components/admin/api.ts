'use client'

import { useCallback, useEffect, useState } from 'react'

/** Fired whenever an admin API call answers 401 so the auth provider can send the user to /admin/login. */
export const ADMIN_UNAUTHORIZED_EVENT = 'kt-admin-unauthorized'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * JSON fetch for admin pages. Throws an ApiError carrying the server's `{ error }` message.
 * A 401 also notifies the auth provider (session expired / signed out elsewhere).
 */
export async function adminFetch<T = unknown>(url: string, options: { method?: Method; body?: unknown } = {}): Promise<T> {
  const { method = 'GET', body } = options
  let res: Response
  try {
    res = await fetch(url, {
      method,
      cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Network error — check your connection and try again.', 0)
  }

  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    // empty / non-JSON body
  }

  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(ADMIN_UNAUTHORIZED_EVENT))
    }
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : '') ||
      (res.status === 403 ? 'You do not have permission for this action.' : `Request failed (${res.status}).`)
    throw new ApiError(message, res.status)
  }
  return data as T
}

export function errorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof Error && err.message) return err.message
  return fallback
}

interface FetchState<T> {
  key: string | null
  data: T | null
  error: string
}

/**
 * Loads `url` (pass null to skip) and exposes `reload()` plus `setData()` for optimistic updates.
 * Keeps the previous data visible while a reload is in flight.
 */
export function useAdminData<T>(url: string | null) {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<FetchState<T>>({ key: null, data: null, error: '' })
  const key = url ? `${url}#${tick}` : null

  useEffect(() => {
    if (!url || !key) return
    let cancelled = false
    async function run(target: string, requestKey: string) {
      try {
        const data = await adminFetch<T>(target)
        if (!cancelled) setState({ key: requestKey, data, error: '' })
      } catch (err) {
        if (!cancelled) setState((prev) => ({ key: requestKey, data: prev.data, error: errorMessage(err, 'Could not load data.') }))
      }
    }
    run(url, key)
    return () => {
      cancelled = true
    }
  }, [url, key])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const setData = useCallback((updater: (prev: T | null) => T | null) => {
    setState((prev) => ({ ...prev, data: updater(prev.data) }))
  }, [])

  return {
    data: state.data,
    error: state.error,
    loading: !!key && state.key !== key,
    reload,
    setData,
  }
}
