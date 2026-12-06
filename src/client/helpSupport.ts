/** Client-portal help / ticket helpers — Chase first, agent on access blockers. */

export const CHASE_SUPPORT_EMAIL = 'treatdealer1337@gmail.com'

/** Local/public path for the polished onboarding walkthrough video. */
export const ONBOARDING_VIDEO_PATH = '/help/onboarding-walkthrough-final.mp4'

export const ONBOARDING_HELP_PAGE = '/help/onboarding.html'

const ACCESS_BLOCKER_RE =
  /email not confirmed|confirm(ation)?|rate limit|invalid login|already registered|signup|sign.?up|create account|join with invite|invite-only|invite code|user already|otp|magic link/i

export function isAccountAccessBlocker(message: string | null | undefined): boolean {
  if (!message) return false
  return ACCESS_BLOCKER_RE.test(message)
}

export function buildChaseMailto(opts: {
  subject: string
  body: string
}): string {
  const params = new URLSearchParams({
    subject: opts.subject,
    body: opts.body,
  })
  return `mailto:${CHASE_SUPPORT_EMAIL}?${params.toString()}`
}

export function accessTicketDraft(opts: {
  email?: string
  errorMessage?: string | null
  path?: string
}): { title: string; body: string; category: 'access'; escalateToAgent: true } {
  const err = opts.errorMessage?.trim() || 'Account creation / sign-in blocked'
  const lines = [
    'Legacy K9 client portal — account access trouble',
    '',
    `Reporter email: ${opts.email?.trim() || '(not provided)'}`,
    `Error: ${err}`,
    `Path: ${opts.path || (typeof window !== 'undefined' ? window.location.pathname : '/client.html')}`,
    `When: ${new Date().toISOString()}`,
    '',
    'Routing: Chase first. Escalate to agent if account-creation error blocks sign-in.',
  ]
  return {
    title: `Access blocked: ${err.slice(0, 80)}`,
    body: lines.join('\n'),
    category: 'access',
    escalateToAgent: true,
  }
}

export type HelpTicketInput = {
  title: string
  body: string
  category?: 'bug' | 'request' | 'access' | 'other'
  reporterName?: string
  reporterContact?: string
  /** When true, ticket payload asks Chase to escalate to agent. */
  escalateToAgent?: boolean
}
