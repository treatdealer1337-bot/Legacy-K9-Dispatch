import type { Household } from '../types'

/**
 * Dispatch-only placeholders from the Dog walking clients Maps list
 * (LH-17 unmatched pins). No client-portal account linkage.
 *
 * Future cleanup (not built yet): when a client creates a portal account
 * and locks dog names, match that household to the real portal client and
 * retire/rename this placeholder — do not invent matching logic here.
 */
export const mapsPlaceholderHouseholds: Household[] = [
  {
    id: 'hh-maps-macy-allan',
    name: 'Macy Allan',
    pets: [{ id: 'pet-maps-macy', name: 'Macy' }],
    ownerName: 'Allan',
    contactName: 'Allan',
    address: {
      line1: '6544 Raftelis Rd',
      city: 'Burke',
      state: 'VA',
      postalCode: '22015',
      lat: 38.7675397,
      lng: -77.2859835,
      verifiedBy: 'Chase',
    },
    classification: 'occasional',
    customDurationMin: 30,
    defaultService: 'walk',
    handlerRestrictions: [],
    notes:
      'Maps placeholder (dispatch-only). Future: match to portal account when client locks dogs.',
  },
  {
    id: 'hh-maps-willa-crew',
    name: "Willa's crew",
    pets: [{ id: 'pet-maps-willa-crew', name: "Willa's crew" }],
    ownerName: '',
    contactName: 'Willa',
    address: {
      line1: '3653 Bracknell Dr',
      city: 'Woodbridge',
      state: 'VA',
      postalCode: '22192',
      lat: 38.6983685,
      lng: -77.319139,
      verifiedBy: 'Chase',
    },
    classification: 'occasional',
    customDurationMin: 30,
    defaultService: 'crew',
    handlerRestrictions: [],
    notes:
      'Maps placeholder (dispatch-only). Future: match to portal account when client locks dogs.',
  },
  {
    id: 'hh-maps-jojo-andy',
    name: 'JoJo Andy Jeanne',
    pets: [
      { id: 'pet-maps-jojo', name: 'JoJo' },
      { id: 'pet-maps-andy', name: 'Andy' },
    ],
    ownerName: 'Jeanne',
    contactName: 'Jeanne',
    address: {
      line1: '2031 Paisley Ct',
      city: 'Woodbridge',
      state: 'VA',
      postalCode: '22191',
      lat: 38.594657,
      lng: -77.2763751,
      verifiedBy: 'Chase',
    },
    classification: 'occasional',
    customDurationMin: 30,
    defaultService: 'walk',
    handlerRestrictions: [],
    notes:
      'Maps placeholder (dispatch-only). Future: match to portal account when client locks dogs.',
  },
  {
    id: 'hh-maps-princess-nugget',
    name: 'Princess and chicken nugget',
    pets: [
      { id: 'pet-maps-princess', name: 'Princess' },
      { id: 'pet-maps-chicken-nugget', name: 'Chicken Nugget' },
    ],
    ownerName: '',
    contactName: '',
    address: {
      line1: '13251 Revillo Loop',
      city: 'Woodbridge',
      state: 'VA',
      postalCode: '22191',
      lat: 38.6660298,
      lng: -77.2536173,
      verifiedBy: 'Chase',
    },
    classification: 'occasional',
    customDurationMin: 30,
    defaultService: 'walk',
    handlerRestrictions: [],
    notes:
      'Maps placeholder (dispatch-only). Future: match to portal account when client locks dogs.',
  },
  {
    id: 'hh-maps-daves-dogs',
    name: "Dave's Dogs",
    pets: [{ id: 'pet-maps-daves-dogs', name: "Dave's Dogs" }],
    ownerName: 'Dave',
    contactName: 'Dave',
    address: {
      line1: '13478 Minnieville Rd',
      line2: 'Weekend location',
      city: 'Woodbridge',
      state: 'VA',
      postalCode: '22192',
      lat: 38.656465,
      lng: -77.306461,
      verifiedBy: 'Chase',
    },
    classification: 'occasional',
    customDurationMin: 30,
    defaultService: 'walk',
    handlerRestrictions: [],
    notes:
      'Maps placeholder (dispatch-only) — weekend location pin. Future: match to portal account when client locks dogs.',
  },
]
