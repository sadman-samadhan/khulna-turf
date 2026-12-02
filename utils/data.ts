import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { mockFields, mockComboOffers } from '@/utils/mockData'
import { Field, ComboOffer } from '@/types/turf'

/**
 * Server-side data access shared by route handlers and server components.
 * Mock data is only used when Supabase is not configured at all (local demo mode) —
 * a configured-but-empty database shows real (empty) data instead of fake records.
 */

export async function getFields({ includeInactive = false } = {}): Promise<Field[]> {
  if (!isSupabaseConfigured()) {
    return includeInactive ? mockFields : mockFields.filter((f) => f.status !== 'inactive')
  }
  const supabase = createAdminClient()
  let query = supabase.from('fields').select('*').order('display_order', { ascending: true })
  if (!includeInactive) query = query.neq('status', 'inactive')
  const { data, error } = await query
  if (error) {
    console.error('getFields failed:', error.message)
    return []
  }
  return (data || []) as Field[]
}

export async function getField(id: string): Promise<Field | null> {
  if (!isSupabaseConfigured()) return mockFields.find((f) => f.id === id) || null
  const supabase = createAdminClient()
  const { data } = await supabase.from('fields').select('*').eq('id', id).maybeSingle()
  return (data as Field) || null
}

export async function getCombos({ includeInactive = false } = {}): Promise<ComboOffer[]> {
  if (!isSupabaseConfigured()) {
    return includeInactive ? mockComboOffers : mockComboOffers.filter((c) => c.is_active)
  }
  const supabase = createAdminClient()
  let query = supabase.from('combo_offers').select('*').order('display_order', { ascending: true })
  if (!includeInactive) query = query.eq('is_active', true)
  const { data, error } = await query
  if (error) {
    console.error('getCombos failed:', error.message)
    return []
  }
  return (data || []) as ComboOffer[]
}

export async function getCombo(id: string): Promise<ComboOffer | null> {
  if (!isSupabaseConfigured()) return mockComboOffers.find((c) => c.id === id) || null
  const supabase = createAdminClient()
  const { data } = await supabase.from('combo_offers').select('*').eq('id', id).maybeSingle()
  return (data as ComboOffer) || null
}
