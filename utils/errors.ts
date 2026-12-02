/** Best-effort readable message from an unknown thrown value (including axios errors). */
export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error && typeof error === 'object') {
    const e = error as { response?: { data?: unknown }; message?: unknown }
    const data = e.response?.data as { error?: unknown; statusMessage?: unknown } | undefined
    if (typeof data?.error === 'string') return data.error
    if (typeof data?.statusMessage === 'string') return data.statusMessage
    if (typeof e.message === 'string' && e.message) return e.message
  }
  if (typeof error === 'string' && error) return error
  return fallback
}

/** Response body of an axios error, for logging. */
export function errorDetails(error: unknown): unknown {
  if (error && typeof error === 'object' && 'response' in error) {
    return (error as { response?: { data?: unknown } }).response?.data ?? error
  }
  return error instanceof Error ? error.message : error
}
