/** How the client found Legacy K9 (portal onboard). */
export type ReferralSource = 'google' | 'referral' | 'social' | 'other'

export const REFERRAL_SOURCE_OPTIONS: {
  value: ReferralSource
  label: string
}[] = [
  { value: 'google', label: 'Google' },
  { value: 'referral', label: 'Someone referred me' },
  { value: 'social', label: 'Social media' },
  { value: 'other', label: 'Other' },
]

export function isReferralSource(value: string): value is ReferralSource {
  return (
    value === 'google' ||
    value === 'referral' ||
    value === 'social' ||
    value === 'other'
  )
}

export function referralSourceLabel(
  source: string | null | undefined,
): string | null {
  if (!source) return null
  const match = REFERRAL_SOURCE_OPTIONS.find((o) => o.value === source)
  return match?.label ?? source
}

export function referralDetailHint(source: ReferralSource | ''): string {
  switch (source) {
    case 'referral':
      return 'Who referred you? (optional)'
    case 'social':
      return 'Which platform? (optional)'
    case 'other':
      return 'Tell us more (optional)'
    default:
      return 'Anything else? (optional)'
  }
}

export function formatReferralDisplay(
  source: string | null | undefined,
  detail: string | null | undefined,
): string | null {
  const label = referralSourceLabel(source)
  const note = detail?.trim() || null
  if (!label && !note) return null
  if (label && note) return `${label} · ${note}`
  return label || note
}
