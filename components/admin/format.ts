import { addDaysToDateStr } from '@/utils/time'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 'YYYY-MM-DD' → 'Thu, 8 Oct 2026' without any timezone shifting. */
export function formatDateStr(dateStr: string | null | undefined, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!dateStr) return '—'
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return dateStr
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const { weekday = true, year = true } = opts
  return `${weekday ? `${WEEKDAYS[dow]}, ` : ''}${d} ${MONTHS[m - 1]}${year ? ` ${y}` : ''}`
}

/** 'Today' / 'Tomorrow' / 'Yesterday' or a short date. */
export function relativeDay(dateStr: string, today: string): string {
  if (dateStr === today) return 'Today'
  if (dateStr === addDaysToDateStr(today, 1)) return 'Tomorrow'
  if (dateStr === addDaysToDateStr(today, -1)) return 'Yesterday'
  return formatDateStr(dateStr, { year: dateStr.slice(0, 4) !== today.slice(0, 4) })
}

/** ISO timestamp → '8 Oct, 6:30 PM' in Bangladesh time. */
export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt)
}

export function shortRef(id: string): string {
  return `#${id.slice(0, 8).toUpperCase()}`
}
