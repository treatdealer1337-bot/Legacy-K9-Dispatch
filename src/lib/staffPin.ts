import { supabase } from './supabase'

/** sessionStorage flag — unlock lasts for this browser tab session only. */
export const STAFF_UNLOCK_KEY = 'lk9-staff-unlocked'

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

export function isStaffUnlocked(): boolean {
  try {
    return sessionStorage.getItem(STAFF_UNLOCK_KEY) === '1'
  } catch {
    return false
  }
}

export function markStaffUnlocked(): void {
  try {
    sessionStorage.setItem(STAFF_UNLOCK_KEY, '1')
  } catch {
    /* private mode / blocked storage — still allow in-memory unlock via React */
  }
}

export function clearStaffUnlock(): void {
  try {
    sessionStorage.removeItem(STAFF_UNLOCK_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Verify a staff PIN.
 * 1) Supabase RPC `verify_app_pin` (existing remote helper; PIN stays server-side)
 * 2) Optional `VITE_STAFF_PIN` equality fallback
 * On RPC success, best-effort `claim_staff_access` for portal RLS helpers.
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
        try {
          await supabase.rpc('claim_staff_access', { pin: trimmed })
        } catch {
          /* optional grant for portal RLS — board itself uses anon policies */
        }
        return { ok: true, via: 'rpc' }
      }
    }
  } catch {
    /* RPC missing or network — try env fallback */
  }

  const expected = staffPinEnvFallback()
  if (expected && trimmed === expected) {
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
