// Venue facts shown across the public site. Admin-editable copies live in the `settings`
// table; these are the defaults used by static UI (navbar, footer) and as fallbacks.
export const SITE = {
  name: 'Khulna Turf',
  tagline: 'Football, badminton & swimming — book your slot online',
  phone: '01407-505404',
  phoneHref: 'tel:+8801407505404',
  whatsappHref: 'https://wa.me/8801407505404',
  address: '40-41, M A Bari Road, Gollamari Link Road, Khulna 9100',
  area: 'Gollamari · Sonadanga, Khulna',
  mapsUrl:
    'https://www.google.com/maps/place/Khulna+Turf/@22.8105524,89.5407334,17z/data=!3m1!4b1!4m6!3m5!1s0x39ff9b006082217f:0x89cc6eb21b6df27d!8m2!3d22.8105524!4d89.5407334!16s%2Fg%2F11z7309vkr',
  mapsEmbedUrl: 'https://maps.google.com/maps?q=22.8105524,89.5407334&z=16&output=embed',
  facebookUrl: 'https://www.facebook.com/p/Khulna-Turf-61588933015299/',
  coordinates: { lat: 22.8105524, lng: 89.5407334 },
} as const

export const SPORT_META: Record<string, { label: string; emoji: string; accent: string; soft: string }> = {
  football: { label: 'Football', emoji: '⚽', accent: 'text-pitch-700', soft: 'bg-pitch-50 ring-pitch-200' },
  badminton: { label: 'Badminton', emoji: '🏸', accent: 'text-amber-700', soft: 'bg-amber-50 ring-amber-200' },
  swimming: { label: 'Swimming', emoji: '🏊', accent: 'text-sky-700', soft: 'bg-sky-50 ring-sky-200' },
  cricket: { label: 'Cricket', emoji: '🏏', accent: 'text-violet-700', soft: 'bg-violet-50 ring-violet-200' },
  other: { label: 'Sports', emoji: '🎯', accent: 'text-slate-700', soft: 'bg-slate-100 ring-slate-200' },
}

export function sportMeta(type?: string) {
  return SPORT_META[type || 'other'] || SPORT_META.other
}
