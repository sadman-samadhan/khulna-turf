import { createAdminClient, isSupabaseConfigured } from '@/utils/supabase/server'
import { TurfSettings, PublicTurfSettings, defaultSettings, toPublicSettings } from '@/types/settings'

export type { TurfSettings, PublicTurfSettings }
export { defaultSettings, toPublicSettings }

/** Full settings including bKash merchant credentials. Server-only — never send to the browser unredacted. */
export async function getTurfSettings(): Promise<TurfSettings> {
  const withEnvFallbacks = (s: TurfSettings): TurfSettings => ({
    ...s,
    bkash_api_url: s.bkash_api_url || process.env.BKASH_API_URL || defaultSettings.bkash_api_url,
    bkash_app_key: s.bkash_app_key || process.env.BKASH_APP_KEY || '',
    bkash_app_secret: s.bkash_app_secret || process.env.BKASH_APP_SECRET || '',
    bkash_username: s.bkash_username || process.env.BKASH_USERNAME || '',
    bkash_password: s.bkash_password || process.env.BKASH_PASSWORD || '',
  })

  if (!isSupabaseConfigured()) return withEnvFallbacks(defaultSettings)

  try {
    const supabase = createAdminClient()
    const { data, error } = await supabase.from('settings').select('*').eq('id', 1).maybeSingle()
    if (error || !data) return withEnvFallbacks(defaultSettings)

    // Ignore NULL columns so defaults still apply
    const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null))
    return withEnvFallbacks({ ...defaultSettings, ...clean } as TurfSettings)
  } catch {
    return withEnvFallbacks(defaultSettings)
  }
}

export async function getPublicSettings(): Promise<PublicTurfSettings> {
  return toPublicSettings(await getTurfSettings())
}
