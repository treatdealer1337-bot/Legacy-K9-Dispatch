/** Portal service catalog — shared with pricing guide + handler earnings (LH-33). */

export type PortalServiceId =
  | 'short_visit'
  | 'walk'
  | 'extended'
  | 'pet_sit'
  | 'house_sit'
  | 'pack_hike'
  | 'nail_trim'
  | 'backyard_scoop'

export type SittingVisitsPerDay = 2 | 3 | 4

export type PortalServiceKind = 'walk' | 'sit' | 'addon'

export interface PortalService {
  id: PortalServiceId
  title: string
  kicker: string
  duration: string
  summary: string
  /** How selection routes into intake / booking. */
  kind: PortalServiceKind
  /** Matches dispatch ServiceType when applicable. */
  dispatchType?: string
}

/** Selection is live on the pricing guide and portal home. */
export const SERVICES_SELECTABLE = true

/**
 * Client-facing rate placeholder. Rates are custom per client — never invent
 * a public dollar amount. Handlers override in earnings (LH-33 / LH-14).
 */
export const RATE_PLACEHOLDER = 'Custom · TBD'

export const PORTAL_SERVICES: PortalService[] = [
  {
    id: 'short_visit',
    title: 'Drop-in visit',
    kicker: 'Walks',
    duration: '30 minutes',
    summary:
      'A short stop at your house — potty, water, and a quick neighborhood loop when that is all you need.',
    kind: 'walk',
    dispatchType: 'short_visit',
  },
  {
    id: 'walk',
    title: 'Scheduled walk',
    kicker: 'Walks',
    duration: '30 minutes',
    summary:
      'A planned neighborhood walk on your recurring or one-off schedule. Meet and greet first when you are new.',
    kind: 'walk',
    dispatchType: 'walk',
  },
  {
    id: 'extended',
    title: 'Extended walk',
    kicker: 'Walks',
    duration: '60 minutes',
    summary:
      'A full hour when a half-hour visit is not enough time for your dog.',
    kind: 'walk',
    dispatchType: 'extended',
  },
  {
    id: 'pet_sit',
    title: 'Pet sitting',
    kicker: 'Sitting',
    duration: 'All day · can run for weeks',
    summary:
      'In-home care while you are away — for dogs, cats, and other pets. Each calendar day is tracked separately. You choose 2, 3, or 4 visits per day.',
    kind: 'sit',
    dispatchType: 'pet_sit',
  },
  {
    id: 'house_sit',
    title: 'Overnight house sitting',
    kicker: 'Sitting',
    duration: 'Overnight',
    summary:
      'Someone stays overnight in your home with feeding and care covered. Distinct from daytime pet-sitting visits.',
    kind: 'sit',
    dispatchType: 'house_sit',
  },
  {
    id: 'pack_hike',
    title: 'Pack hike',
    kicker: 'Add-on',
    duration: 'Pack outing',
    summary:
      'A longer outing with the pack. Ask through the portal if you want this instead of a neighborhood walk.',
    kind: 'addon',
  },
  {
    id: 'nail_trim',
    title: 'Nail trimmings',
    kicker: 'Add-on',
    duration: 'Standalone add-on',
    summary:
      'A nail trim on its own — separate from walks and pet sitting.',
    kind: 'addon',
  },
  {
    id: 'backyard_scoop',
    title: 'Backyard scooping',
    kicker: 'Add-on',
    duration: 'Scheduled scoop visit',
    summary:
      'Not part of a walk. A separate visit to scoop the backyard when you would rather not pick it up yourself.',
    kind: 'addon',
  },
]

export const PORTAL_SERVICE_IDS: PortalServiceId[] = PORTAL_SERVICES.map(
  (s) => s.id,
)

export function getPortalService(
  id: string | null | undefined,
): PortalService | undefined {
  if (!id) return undefined
  return PORTAL_SERVICES.find((s) => s.id === id)
}

export function isPortalServiceId(id: string): id is PortalServiceId {
  return PORTAL_SERVICE_IDS.includes(id as PortalServiceId)
}

/** Legacy walk label used by walk intake header. */
export const WALK_SERVICE = {
  id: 'walk' as const,
  title: 'Scheduled walk',
  duration: '30 minutes',
  summary:
    'A planned neighborhood walk with your dog. Starts with a meet and greet so the handler can come see the dog first.',
}

/** Shared sitting product — dogs, cats, and other pets use the same intake + day tracker. */
export const SITTING_SERVICE = {
  id: 'pet_sit' as const,
  title: 'Pet sitting',
  duration: 'All day · can run for weeks',
  summary:
    'In-home care while you are away — for dogs, cats, and other pets. Each calendar day is tracked separately. You choose 2, 3, or 4 visits per day.',
}

/** @deprecated Prefer PORTAL_SERVICES pet_sit — kept for older home copy. */
export const DOG_SITTING_SERVICE = {
  id: 'dog_sit' as const,
  title: 'Dog sitting',
  duration: 'All day · can run for weeks',
  summary:
    'In-home care for your dog while you are away. Each calendar day is tracked separately. You choose 2, 3, or 4 visits per day.',
  kicker: 'Dog sitting',
}

/** @deprecated Prefer PORTAL_SERVICES pet_sit — kept for older home copy. */
export const CAT_SITTING_SERVICE = {
  id: 'cat_sit' as const,
  title: 'Cat sitting',
  duration: 'All day · can run for weeks',
  summary:
    'In-home care for your cat while you are away — litter, food, water, and company on your schedule. Same visit frequencies as dog sitting.',
  kicker: 'Cat sitting',
}

export const SITTING_FREQUENCY: Record<
  SittingVisitsPerDay,
  { label: string; cadence: string; detail: string }
> = {
  2: {
    label: '2 visits per day',
    cadence: 'Morning and evening',
    detail:
      'A morning visit and an evening visit. Good when your pet is comfortable with a longer stretch between check-ins.',
  },
  3: {
    label: '3 visits per day',
    cadence: 'Morning, midday, and evening',
    detail:
      'Three evenly spaced visits. Adds a midday check for food, potty or litter, water, and company.',
  },
  4: {
    label: '4 visits per day',
    cadence: 'Morning, late morning, afternoon, and evening',
    detail:
      'Four visits across the day. The most coverage — shorter gaps between care.',
  },
}

export const SITTING_FREQUENCY_ORDER: SittingVisitsPerDay[] = [2, 3, 4]

/** Labels for the collapsed portal day view (checkmark per visit). */
export function sittingVisitLabels(visitsPerDay: number): string[] {
  if (visitsPerDay >= 4) {
    return ['Morning', 'Late morning', 'Afternoon', 'Evening']
  }
  if (visitsPerDay >= 3) {
    return ['Morning', 'Afternoon', 'Evening']
  }
  return ['Morning', 'Evening']
}

/**
 * DEFERRED — do not build the handler pet-sitting notes checklist yet.
 * Staff will later complete a per-visit checklist (food, water, meds given,
 * potty, mood, home notes). Client portal only needs to know this is coming.
 */
export const HANDLER_SITTING_CHECKLIST_DEFERRED = true
