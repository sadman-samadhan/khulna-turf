// Time helpers shared by server and client.
// All slot math is done on plain 'YYYY-MM-DD' strings and minutes-from-midnight so results
// never depend on the timezone of the machine running the code (Vercel runs in UTC,
// customers are in Bangladesh).

export const VENUE_TIMEZONE = 'Asia/Dhaka'

/** Parses 'HH:MM' / 'HH:MM:SS' into minutes from midnight. '24:00' → 1440. */
export function timeToMinutes(timeStr: string | null | undefined, isEndTime = false): number {
  if (!timeStr) return isEndTime ? 1440 : 0
  const [hStr, mStr] = timeStr.split(':')
  const h = parseInt(hStr, 10) || 0
  const m = parseInt(mStr || '0', 10) || 0
  // A closing/end time of 00:00 means midnight at the end of the day
  if (isEndTime && h === 0 && m === 0) return 1440
  return Math.min(h * 60 + m, 1440)
}

/** Minutes from midnight → 'HH:MM:SS'. 1440 → '24:00:00' (valid for Postgres TIME). */
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`
}

/** Value usable by <input type="time"> (which rejects '24:00'). */
export function toTimeInputValue(timeStr: string | null | undefined, fallback = '00:00'): string {
  if (!timeStr) return fallback
  const hhmm = timeStr.substring(0, 5)
  return hhmm.startsWith('24') ? '00:00' : hhmm
}

/** Day of week (0 = Sunday … 6 = Saturday) for a 'YYYY-MM-DD' string, timezone independent. */
export function dayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Adds days to a 'YYYY-MM-DD' string. */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

/** Current date and minutes-from-midnight at the venue. */
export function venueNow(now: Date = new Date()): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VENUE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00'
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: parseInt(get('hour'), 10) * 60 + parseInt(get('minute'), 10),
  }
}

/** Local calendar date of a JS Date (used for dates picked in the browser calendar). */
export function localDateStr(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** 'HH:MM:SS' → '6:30 PM'. */
export function formatSlotTime(timeStr: string): string {
  if (!timeStr) return ''
  const [hStr, mStr = '00'] = timeStr.split(':')
  const hour = parseInt(hStr, 10) % 24
  const ampm = hour >= 12 ? 'PM' : 'AM'
  const displayH = hour % 12 || 12
  return `${displayH}:${mStr} ${ampm}`
}

/** Normalises Bangladeshi mobile numbers to the 11-digit local form (01XXXXXXXXX). */
export function normalizePhone(phone: string | null | undefined): string {
  let digits = String(phone || '').replace(/\D/g, '')
  if (digits.startsWith('880')) digits = digits.slice(2)
  else if (digits.startsWith('88') && digits.length === 13) digits = digits.slice(2)
  return digits
}

export function isValidBdPhone(phone: string | null | undefined): boolean {
  return /^01[3-9]\d{8}$/.test(normalizePhone(phone))
}

export function formatTaka(amount: number | string | null | undefined): string {
  return `৳${Number(amount || 0).toLocaleString('en-US')}`
}
