/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
  /** When 'true' in non-production builds, include K9 badge-demo seed rows. */
  readonly VITE_K9_TEST_SEED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
