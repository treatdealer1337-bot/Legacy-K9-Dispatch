import { supabase } from './supabase'

/** localStorage key — stores unlock expiry as epoch ms. */
export const STAFF_UNLOCK_KEY = 'lk9-staff-unlocked-until'

/** Legacy tab-only flag from the first PIN gate; cleared on read/write. */
const LEGACY_STAFF_UNLOCK_KEY = 'lk9-staff-unlocked'

/** How long a successful PIN keeps the K9 staff board unlocked on this device. */
export const STAFF_UNLOCK_TTL_MS = 30 * 60 * 1000

/**
 * Optional client-side fallback when Supabase `verify_app_pin` is unavailable.
 * Prefer the server RPC (PIN stays out of the bundle). Chase sets this in
 * Vercel → Project → Settings → Environment Variables as `VITE_STAFF_PIN`
 * (Production + Preview). Do not commit a real value.
 */
export function staffPinEnvFallback(): string | undefined {
  const raw = import.meta.env.VITE_STAFF_PIN
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function clearLegacySessionUnlock(): void {
  try {
    sessionStorage.removeItem(LEGACY_STAFF_UNLOCK_KEY)
  } catch {
    /* ignore */
  }
}

/** Remaining unlock expiry (epoch ms), or null if locked / expired. */
export function getStaffUnlockExpiresAt(): number | null {
  clearLegacySessionUnlock()
  try {
    const raw = localStorage.getItem(STAFF_UNLOCK_KEY)
    if (!raw) return null
    const expiresAt = Number(raw)
    if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
      localStorage.removeItem(STAFF_UNLOCK_KEY)
      return null
    }
    return expiresAt
  } catch {
    return null
  }
}

export function isStaffUnlocked(): boolean {
  return getStaffUnlockExpiresAt() !== null
}

export function markStaffUnlocked(): void {
  clearLegacySessionUnlock()
  try {
    localStorage.setItem(
      STAFF_UNLOCK_KEY,
      String(Date.now() + STAFF_UNLOCK_TTL_MS),
    )
  } catch {
    /* private mode / blocked storage — still allow in-memory unlock via React */
  }
}

export function clearStaffUnlock(): void {
  clearLegacySessionUnlock()
  try {
    localStorage.removeItem(STAFF_UNLOCK_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Ensure an authenticated session so `claim_staff_access` / portal RLS can run.
 * Dispatch board itself still works as anon; this is for portal booking feed.
 */
export async function ensureStaffAuthSession(): Promise<void> {
  const { data } = await supabase.auth.getSession()
  if (data.session) return
  const { error } = await supabase.auth.signInAnonymously()
  if (error) {
    console.warn('staff anonymous session unavailable:', error.message)
  }
}

/** Best-effort staff grant for portal_bookings RLS after a valid PIN. */
export async function claimStaffPortalAccess(pin: string): Promise<void> {
  try {
    await ensureStaffAuthSession()
    await supabase.rpc('claim_staff_access', { pin: pin.trim() })
  } catch (err) {
    console.warn(
      'claim_staff_access skipped:',
      err instanceof Error ? err.message : err,
    )
  }
}

/**
 * Verify a staff PIN.
 * 1) Supabase RPC `verify_app_pin` (existing remote helper; PIN stays server-side)
 * 2) Optional `VITE_STAFF_PIN` equality fallback
 * On success, best-effort anonymous session + `claim_staff_access` for portal RLS.
 */
export async function verifyStaffPin(pin: string): Promise<{
  ok: boolean
  via: 'rpc' | 'env' | null
  message?: string
}> {
  const trimmed = pin.trim()
  if (!trimmed) {
    return { ok: false, via: null, message: 'Enter the staff PIN.' }
  }

  let rpcAnswered = false
  try {
    const { data, error } = await supabase.rpc('verify_app_pin', {
      pin: trimmed,
    })
    if (!error) {
      rpcAnswered = true
      if (data === true) {
        await claimStaffPortalAccess(trimmed)
        return { ok: true, via: 'rpc' }
      }
    }
  } catch {
    /* RPC missing or network — try env fallback */
  }

  const expected = staffPinEnvFallback()
  if (expected && trimmed === expected) {
    await claimStaffPortalAccess(trimmed)
    return { ok: true, via: 'env' }
  }

  if (rpcAnswered) {
    return { ok: false, via: null, message: 'Incorrect PIN.' }
  }

  if (!expected) {
    return {
      ok: false,
      via: null,
      message:
        'Staff PIN not configured. Chase: set the PIN in Supabase (verify_app_pin) or VITE_STAFF_PIN in Vercel env.',
    }
  }

  return { ok: false, via: null, message: 'Incorrect PIN.' }
}
