import type { DayId, TimeWindow, Visit, VisitStatus } from '../types'
import { directory } from './directory'
import { resolveDuration } from '../utils'

type SeedRow = {
  householdId: string
  /** Kept on the record for later — not shown in the UI yet */
  price: number
  timeWindow: TimeWindow
  hardTime?: string
  serviceType?: Visit['serviceType']
  notes?: string
  status: VisitStatus
}

function rows(day: DayId, items: SeedRow[]): Visit[] {
  return items.map((item, i) => {
    const household = directory.find((h) => h.id === item.householdId)
    const serviceType = item.serviceType ?? household?.defaultService ?? 'walk'
    return {
      id: `w47-${day}-${item.householdId}-${i}`,
      weekNumber: 47,
      householdId: item.householdId,
      day,
      timeWindow: item.timeWindow,
      hardTime: item.hardTime,
      price: item.price,
      // 30 min default; Molly (and any customDurationMin) wins via resolveDuration
      durationMin: resolveDuration(household, serviceType),
      serviceType,
      status: item.status,
      claimedBy: [],
      notes: item.notes,
    }
  })
}

const done: VisitStatus = 'completed'
const open: VisitStatus = 'confirmed'
const needsApproval: VisitStatus = 'requested'

/** Week 47 schedule — bones only; price stored, duration = 30 unless client says otherwise */
export const seedVisits: Visit[] = [
  ...rows('mon', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    { householdId: 'hh-milo-marley', price: 64, timeWindow: 'morning', status: done },
    { householdId: 'hh-scotti', price: 20, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-shyla', price: 20, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'late', status: done },
  ]),

  ...rows('tue', [
    {
      householdId: 'hh-molly',
      price: 120,
      timeWindow: 'morning',
      serviceType: 'extended',
      status: done,
    },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'morning', status: done },
    { householdId: 'hh-rocco', price: 25, timeWindow: 'morning', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    {
      householdId: 'hh-neville',
      price: 150,
      timeWindow: 'evening',
      serviceType: 'crew',
      status: done,
    },
  ]),

  ...rows('wed', [
    {
      householdId: 'hh-neville',
      price: 55,
      timeWindow: 'morning',
      serviceType: 'crew',
      status: done,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'morning', status: done },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'late', status: done },
  ]),

  ...rows('thu', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'morning', status: done },
    {
      householdId: 'hh-zoey',
      price: 25,
      timeWindow: 'morning',
      hardTime: '10:00 AM',
      status: done,
    },
    { householdId: 'hh-rocco', price: 25, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'late', status: done },
  ]),

  ...rows('fri', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    {
      householdId: 'hh-zoey',
      price: 25,
      timeWindow: 'morning',
      hardTime: '8:00 AM',
      status: done,
    },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'morning', status: done },
    { householdId: 'hh-alfie', price: 50, timeWindow: 'afternoon', status: open },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: open },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: open },
    {
      householdId: 'hh-rocco',
      price: 25,
      timeWindow: 'evening',
      hardTime: '8:00 PM',
      status: open,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: open },
    {
      householdId: 'hh-scotti',
      price: 20,
      timeWindow: 'evening',
      status: needsApproval,
      notes: 'Client request — pending Legacy K9 approval',
    },
    {
      householdId: 'hh-shyla',
      price: 20,
      timeWindow: 'late',
      status: needsApproval,
      notes: 'Voice add — pending Legacy K9 approval',
    },
  ]),

  ...rows('sat', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: open },
    { householdId: 'hh-coco', price: 25, timeWindow: 'morning', status: open },
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: open },
    { householdId: 'hh-coco', price: 25, timeWindow: 'afternoon', status: open },
    {
      householdId: 'hh-reese',
      price: 25,
      timeWindow: 'afternoon',
      hardTime: '5:00 PM',
      status: open,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: open },
    { householdId: 'hh-coco', price: 25, timeWindow: 'evening', status: open },
    {
      householdId: 'hh-nico',
      price: 140,
      timeWindow: 'evening',
      serviceType: 'crew',
      status: open,
    },
    {
      householdId: 'hh-amy',
      price: 75,
      timeWindow: 'afternoon',
      hardTime: '12–8',
      serviceType: 'crew',
      notes: '12–8 window',
      status: open,
    },
    {
      householdId: 'hh-frank',
      price: 0,
      timeWindow: 'late',
      hardTime: '9:00 PM',
      serviceType: 'short_visit',
      notes: 'Let out',
      status: open,
    },
  ]),

  ...rows('sun', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: open },
    { householdId: 'hh-coco', price: 25, timeWindow: 'morning', status: open },
    {
      householdId: 'hh-reese',
      price: 25,
      timeWindow: 'morning',
      hardTime: '9:00 AM',
      status: open,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: open },
    { householdId: 'hh-coco', price: 25, timeWindow: 'afternoon', status: open },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: open },
    { householdId: 'hh-coco', price: 25, timeWindow: 'evening', status: open },
    {
      householdId: 'hh-nico',
      price: 140,
      timeWindow: 'evening',
      serviceType: 'crew',
      status: open,
    },
    {
      householdId: 'hh-frank',
      price: 85,
      timeWindow: 'evening',
      serviceType: 'pet_sit',
      status: open,
    },
  ]),
]
