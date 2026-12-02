export type SportType = 'football' | 'badminton' | 'swimming' | 'cricket' | 'other'

export interface FieldTierSettings {
  off_peak?: { start_time: string; end_time: string }
  on_peak?: { start_time: string; end_time: string }
  super_peak?: { weekend_days: number[]; start_time: string; end_time: string }
}

export interface Field {
  id: string
  name: string
  sport_type: SportType
  description: string
  size: string
  hourly_rate: number
  status: 'active' | 'inactive' | 'maintenance'
  cover_image_url: string
  images: string[]
  amenities: string[]
  display_order: number
  advance_fee?: number
  rules?: string
  dimensions?: { length?: string; width?: string; unit?: string; format?: string }
  // Legacy columns: the schedule is fixed in code (utils/slotGenerator.ts) — 90-min slots, 24 hours
  slot_duration_minutes?: number
  opening_time?: string
  closing_time?: string
  off_peak_price?: number // e.g. 1200
  on_peak_price?: number // e.g. 1600
  super_peak_price?: number // e.g. 2000
  tier_settings?: FieldTierSettings
  created_at?: string
  updated_at?: string
}

export type SlotTier = 'off_peak' | 'on_peak' | 'super_peak'

export interface Slot {
  id: string
  field_id: string
  slot_date: string
  start_time: string
  end_time: string
  price: number
  status: 'available' | 'booked' | 'blocked' | 'maintenance'
  tier?: SlotTier
  duration_minutes?: number
  price_override?: boolean // true when an admin set a custom price for this slot
  is_past?: boolean // computed: the slot has already started (venue time)
  created_at?: string
  field?: Field
}

/** What the browser sends when booking: the server re-derives price/tier/end time itself. */
export interface SlotRequest {
  field_id?: string
  slot_date: string
  start_time: string
}

export interface Booking {
  id: string
  slot_id?: string | null
  field_id: string
  customer_name: string
  customer_phone: string
  customer_email?: string | null
  booking_date: string
  start_time: string
  end_time: string
  total_price: number
  payment_method: 'BKASH' | 'BKASH_PERSONAL' | 'CASH'
  payment_status: 'Pending' | 'Paid' | 'Failed' | 'Pending Verification' | 'Refunded'
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show'
  advance_fee?: number
  advance_paid?: boolean
  remaining_amount?: number
  remaining_payment_method?: string
  remaining_payment_status?: string
  coupon_id?: string | null
  coupon_code?: string | null
  discount_amount?: number
  combo_offer_id?: string | null
  slot_ids?: string[]
  customer_id?: string | null
  is_admin_booking?: boolean
  source?: 'online' | 'admin' | 'phone'
  payment_details?: {
    trx_id?: string
    payment_id?: string
    sender_number?: string
    transaction_id?: string
    amount?: number
    customer_bkash_number?: string
    [key: string]: unknown
  }
  admin_notes?: string | null
  created_at?: string
  updated_at?: string
  field?: Field
  slot?: Slot
}

export interface Payment {
  id: string
  booking_id: string
  payment_method: string
  amount: number
  trx_id?: string
  payment_id?: string
  status: 'pending' | 'completed' | 'failed' | 'refunded'
  bkash_payload?: unknown
  created_at?: string
  booking?: Booking
}

export interface Customer {
  id: string
  name: string
  phone: string
  email?: string | null
  total_bookings: number
  total_spent: number
  last_booking_date?: string | null
  notes?: string | null
  tags?: string[]
  created_at?: string
  updated_at?: string
}

export interface Coupon {
  id: string
  code: string
  description?: string | null
  discount_type: 'fixed' | 'percentage'
  discount_value: number
  min_order_amount?: number
  max_discount?: number | null
  applicable_fields?: string[]
  applicable_sports?: string[]
  usage_limit?: number
  used_count?: number
  valid_from?: string
  valid_until?: string | null
  is_active: boolean
  created_at?: string
}

export interface ComboSlot {
  field_id: string
  duration_minutes: number // 90 for football, 60 for swimming
  label: string            // e.g. "Football Match", "Swimming Session"
}

export interface ComboOffer {
  id: string
  name: string
  description?: string | null
  slots: ComboSlot[]
  combo_price: number
  original_price: number
  advance_fee?: number
  is_active: boolean
  display_order?: number
  created_at?: string
  updated_at?: string
}

export interface AdminUser {
  id: string
  auth_user_id?: string
  email: string
  name: string
  role: 'superadmin' | 'admin' | 'staff'
  is_active: boolean
  created_at?: string
  updated_at?: string
}

