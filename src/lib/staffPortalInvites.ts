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

/** Absolute invite URL staff can paste into any message. */
export function staffInviteShareUrl(pathOrToken: string): string {
  const path = pathOrToken.startsWith('/')
    ? pathOrToken
    : `/client.html?invite=${encodeURIComponent(pathOrToken)}`
  if (typeof window === 'undefined') return path
  return `${window.location.origin}${path}`
}

/** Ready-to-paste staff message with the full invite hyperlink. */
export function staffInviteShareMessage(pathOrToken: string): string {
  const url = staffInviteShareUrl(pathOrToken)
  return `Please fill out our Legacy K9 forms: ${url}`
}

/** Digits / E.164-ish number for sms: / tel: links. */
export function normalizeInvitePhone(phone: string): string {
  const trimmed = phone.trim()
  if (!trimmed) return ''
  const hasPlus = trimmed.startsWith('+')
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return ''
  return hasPlus ? `+${digits}` : digits
}

/**
 * Open the device Messages app with a prefilled invite SMS.
 * No Twilio / server SMS — staff sends from their own phone/plan.
 */
export function buildInviteSmsHref(
  phone: string,
  pathOrToken: string,
): string | null {
  const to = normalizeInvitePhone(phone)
  if (!to) return null
  const body = staffInviteShareMessage(pathOrToken)
  // `?&body=` works on current iOS and Android SMS URL handlers.
  return `sms:${to}?&body=${encodeURIComponent(body)}`
}
