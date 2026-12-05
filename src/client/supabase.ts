import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
}

/**
 * Separate auth storage so client portal sessions do not collide with staff dispatch.
 * Each browser profile keeps its own session — many clients can use the portal at once.
 */
export const clientSupabase = createClient(url, key, {
  auth: {
    storageKey: 'l9k-client-auth',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
})
