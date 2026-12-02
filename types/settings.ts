export interface TurfSettings {
  id?: number
  site_name: string
  site_tagline: string
  phone: string
  whatsapp: string
  address: string
  google_maps_url: string
  facebook_url: string
  operating_hours: string
  slot_duration_minutes: number
  advance_booking_days: number
  // bKash Merchant
  bkash_enabled: boolean
  bkash_api_url: string
  bkash_app_key: string
  bkash_app_secret: string
  bkash_username: string
  bkash_password: string
  // bKash Personal
  bkash_personal_enabled: boolean
  bkash_personal_number: string
  bkash_personal_name: string
  bkash_personal_qr_url: string
  // Cash on Arrival
  cash_on_arrival_enabled: boolean
  banner_alert: string
  // Booking Config & Rules
  advance_booking_fee_label: string
  max_advance_booking_days: number
  custom_slot_durations: number[]
  combo_offers_enabled: boolean
  field_rules: string
  updated_at?: string
}

/** Fields that must never leave the server. */
export const SECRET_SETTING_KEYS = ['bkash_app_key', 'bkash_app_secret', 'bkash_username', 'bkash_password'] as const

export type PublicTurfSettings = Omit<TurfSettings, (typeof SECRET_SETTING_KEYS)[number] | 'bkash_api_url'> & {
  /** True when merchant credentials are configured, so the bKash gateway option can be offered. */
  bkash_gateway_ready: boolean
}

export function toPublicSettings(s: TurfSettings): PublicTurfSettings {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { bkash_app_key, bkash_app_secret, bkash_username, bkash_password, bkash_api_url, ...rest } = s
  return {
    ...rest,
    bkash_gateway_ready: !!(bkash_app_key && bkash_app_secret && bkash_username && bkash_password),
  }
}

export const defaultSettings: TurfSettings = {
  id: 1,
  site_name: 'Khulna Turf',
  site_tagline: 'Premier Sports & Recreation Turf in Khulna',
  phone: '01407-505404',
  whatsapp: '01407-505404',
  address: '40-41, M A Bari Road, Gollamari Link Road, Khulna 9100',
  google_maps_url: 'https://www.google.com/maps/place/Khulna+Turf/@22.8105524,89.5407334,17z/data=!3m1!4b1!4m6!3m5!1s0x39ff9b006082217f:0x89cc6eb21b6df27d!8m2!3d22.8105524!4d89.5407334!16s%2Fg%2F11z7309vkr',
  facebook_url: 'https://www.facebook.com/p/Khulna-Turf-61588933015299/',
  operating_hours: 'Open 24 Hours / 7 Days',
  slot_duration_minutes: 90,
  advance_booking_days: 90,
  bkash_enabled: true,
  bkash_api_url: 'https://tokenized.sandbox.bka.sh/v1.2.0-beta',
  bkash_app_key: '',
  bkash_app_secret: '',
  bkash_username: '',
  bkash_password: '',
  bkash_personal_enabled: true,
  bkash_personal_number: '01407505404',
  bkash_personal_name: 'Khulna Turf',
  bkash_personal_qr_url: '',
  cash_on_arrival_enabled: true,
  banner_alert: '',
  advance_booking_fee_label: 'Booking Advance Fee (bKash)',
  max_advance_booking_days: 90,
  custom_slot_durations: [90],
  combo_offers_enabled: true,
  field_rules: '',
}

