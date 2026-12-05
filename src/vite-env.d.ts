/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
  /** When 'true' in non-production builds, include K9 badge-demo seed rows. */
  readonly VITE_K9_TEST_SEED?: string
  /**
   * Optional staff-board PIN fallback when Supabase `verify_app_pin` is down.
   * Prefer the RPC. Set in Vercel env — never commit a real value.
   */
  readonly VITE_STAFF_PIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
