import { clientSupabase } from './supabase'

export const INVITE_STORAGE_KEY = 'lk9-portal-invite'

export interface PeekPortalInvite {
  ok: boolean
  valid: boolean
  reason?: string
  emailLocked?: boolean
  emailHint?: string | null
  expiresAt?: string | null
  label?: string | null
}

export function readInviteFromLocation(
  search = typeof window !== 'undefined' ? window.location.search : '',
): string {
  try {
    const params = new URLSearchParams(search)
    return (params.get('invite') || params.get('inviteCode') || '').trim()
  } catch {
    return ''
  }
}

export function portalInviteAbsoluteUrl(pathOrToken: string): string {
  const path = pathOrToken.startsWith('/')
    ? pathOrToken
    : `/client.html?invite=${encodeURIComponent(pathOrToken)}`
  if (typeof window === 'undefined') return path
  return `${window.location.origin}${path}`
}

export async function peekPortalInvite(
  token: string,
): Promise<PeekPortalInvite> {
  const { data, error } = await clientSupabase.rpc('peek_portal_invite', {
    p_token: token.trim(),
  })
  if (error) throw error
  return data as PeekPortalInvite
}

export async function redeemPortalInvite(token: string): Promise<void> {
  const { error } = await clientSupabase.rpc('redeem_portal_invite', {
    p_token: token.trim(),
  })
  if (error) throw error
}
