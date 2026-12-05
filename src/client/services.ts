/** Portal v1 service catalog. Clients can see listed types; selection is not live yet. */

export type PortalServiceId = 'walk_30' | 'dog_sit' | 'cat_sit'

export type SittingVisitsPerDay = 2 | 3 | 4

export const SERVICES_SELECTABLE = false

export const WALK_SERVICE = {
  id: 'walk_30' as const,
  title: '30-minute walk',
  duration: '30 minutes',
  summary:
    'A single neighborhood walk with your dog. Starts with a meet and greet so the handler can come see the dog first.',
}

/** Shared sitting product — dogs, cats, and other pets use the same intake + day tracker. */
export const SITTING_SERVICE = {
  id: 'pet_sit' as const,
  title: 'Pet sitting',
  duration: 'All day · can run for weeks',
  summary:
    'In-home care while you are away — for dogs, cats, and other pets. Each calendar day is tracked separately. You choose 2, 3, or 4 visits per day.',
}

export const DOG_SITTING_SERVICE = {
  id: 'dog_sit' as const,
  title: 'Dog sitting',
  duration: 'All day · can run for weeks',
  summary:
    'In-home care for your dog while you are away. Each calendar day is tracked separately. You choose 2, 3, or 4 visits per day.',
  kicker: 'Dog sitting',
}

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
