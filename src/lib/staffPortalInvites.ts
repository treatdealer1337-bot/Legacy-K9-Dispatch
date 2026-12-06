import { supabase } from './supabase'

export interface CreatedPortalInvite {
  ok: boolean
  id: string
  token: string
  label: string | null
  email: string | null
  expiresAt: string | null
  path: string
}

export interface ListedPortalInvite {
  id: string
  token: string
  label: string | null
  email: string | null
  createdAt: string
  expiresAt: string | null
  redeemedAt: string | null
  redeemedBy: string | null
  path: string
}

export async function createPortalInvite(opts: {
  label?: string
  email?: string
  expiresDays?: number
}): Promise<CreatedPortalInvite> {
  const { data, error } = await supabase.rpc('create_portal_invite', {
    p_label: opts.label?.trim() || null,
    p_email: opts.email?.trim() || null,
    p_expires_days: opts.expiresDays ?? 14,
  })
  if (error) throw error
  return data as CreatedPortalInvite
}

export async function listPortalInvites(
  limit = 25,
): Promise<ListedPortalInvite[]> {
  const { data, error } = await supabase.rpc('list_portal_invites', {
    p_limit: limit,
  })
  if (error) throw error
  const payload = data as { ok?: boolean; invites?: ListedPortalInvite[] }
  return payload.invites ?? []
}

export function staffInviteShareUrl(path: string): string {
  if (typeof window === 'undefined') return path
  return `${window.location.origin}${path}`
}
