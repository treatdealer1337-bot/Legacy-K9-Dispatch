import { getPortalService } from '../client/services'
import { supabase } from './supabase'

/** Staff-facing portal client snapshot for Pending detail. */
export interface PortalClientProfile {
  userId: string
  fullName: string
  email: string | null
  phone: string | null
  addressLine1: string | null
  addressLine2: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  emergencyName: string | null
  emergencyPhone: string | null
  vetName: string | null
  vetPhone: string | null
  referralSource: string | null
  referralDetail: string | null
  onboardedAt: string | null
  createdAt: string | null
}

export interface PortalPetDetail {
  id: string
  name: string
  species: string
  breed: string | null
  ageYears: number | null
  medicalNotes: string | null
  behavioralNotes: string | null
  feedingSchedule: string | null
  vetName: string | null
  vetPhone: string | null
  photoUrl: string | null
}

export interface PortalWalkIntakeDetail {
  meetAndGreetRequested: boolean
  meetAndGreetNotes: string | null
  isAggressive: boolean | null
  isCalm: boolean | null
  lovesPeople: boolean | null
  medicineRelevant: boolean
  medicineNotes: string | null
  completedAt: string | null
}

export interface PortalSittingIntakeDetail {
  id: string
  dateStart: string | null
  dateEnd: string | null
  visitsPerDay: number | null
  notes: string | null
  scaffold: boolean
  completedAt: string | null
  createdAt: string | null
}

export interface PortalWaiverDetail {
  version: string
  signedAt: string
  signatureName: string | null
}

export interface PortalBookingDetail {
  id: string
  serviceType: string
  serviceLabel: string
  dateStart: string | null
  dateEnd: string | null
  notes: string | null
  status: string
  createdAt: string
  petIds: string[]
}

export type PortalChecklistState = 'done' | 'missing' | 'partial' | 'na'

export interface PortalChecklistItem {
  id: string
  label: string
  state: PortalChecklistState
  detail?: string | null
}

export interface StaffPortalClientDetail {
  clientUserId: string
  client: PortalClientProfile | null
  pets: PortalPetDetail[]
  waiver: PortalWaiverDetail | null
  walkIntake: PortalWalkIntakeDetail | null
  sittingIntake: PortalSittingIntakeDetail | null
  booking: PortalBookingDetail | null
  checklist: PortalChecklistItem[]
}

type ClientRow = {
  user_id: string
  full_name: string | null
  email: string | null
  phone: string | null
  address_line1: string | null
  address_line2: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  emergency_name: string | null
  emergency_phone: string | null
  vet_name: string | null
  vet_phone: string | null
  referral_source: string | null
  referral_detail: string | null
  onboarded_at: string | null
  created_at: string | null
}

type PetRow = {
  id: string
  name: string
  species: string
  breed: string | null
  age_years: number | null
  medical_notes: string | null
  behavioral_notes: string | null
  feeding_schedule: string | null
  vet_name: string | null
  vet_phone: string | null
  photo_url: string | null
}

type WalkRow = {
  meet_and_greet_requested: boolean
  meet_and_greet_notes: string | null
  is_aggressive: boolean | null
  is_calm: boolean | null
  loves_people: boolean | null
  medicine_relevant: boolean
  medicine_notes: string | null
  completed_at: string | null
}

type SitRow = {
  id: string
  date_start: string | null
  date_end: string | null
  visits_per_day: number | null
  notes: string | null
  scaffold: boolean
  completed_at: string | null
  created_at: string | null
}

type WaiverRow = {
  version: string
  signed_at: string
  signature_name: string | null
}

type BookingRow = {
  id: string
  service_type: string
  date_start: string | null
  date_end: string | null
  notes: string | null
  status: string
  created_at: string
  pet_ids: string[] | null
}

function filled(value: string | null | undefined): boolean {
  return Boolean(value && value.trim())
}

function serviceLabel(serviceType: string): string {
  return getPortalService(serviceType)?.title ?? serviceType.replace(/_/g, ' ')
}

function mapClient(row: ClientRow): PortalClientProfile {
  return {
    userId: row.user_id,
    fullName: row.full_name?.trim() || 'Portal client',
    email: row.email,
    phone: row.phone,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    emergencyName: row.emergency_name,
    emergencyPhone: row.emergency_phone,
    vetName: row.vet_name,
    vetPhone: row.vet_phone,
    referralSource: row.referral_source,
    referralDetail: row.referral_detail,
    onboardedAt: row.onboarded_at,
    createdAt: row.created_at,
  }
}

function mapPet(row: PetRow): PortalPetDetail {
  return {
    id: row.id,
    name: row.name,
    species: row.species,
    breed: row.breed,
    ageYears: row.age_years,
    medicalNotes: row.medical_notes,
    behavioralNotes: row.behavioral_notes,
    feedingSchedule: row.feeding_schedule,
    vetName: row.vet_name,
    vetPhone: row.vet_phone,
    photoUrl: row.photo_url,
  }
}

function mapWalk(row: WalkRow): PortalWalkIntakeDetail {
  return {
    meetAndGreetRequested: row.meet_and_greet_requested,
    meetAndGreetNotes: row.meet_and_greet_notes,
    isAggressive: row.is_aggressive,
    isCalm: row.is_calm,
    lovesPeople: row.loves_people,
    medicineRelevant: row.medicine_relevant,
    medicineNotes: row.medicine_notes,
    completedAt: row.completed_at,
  }
}

function mapSit(row: SitRow): PortalSittingIntakeDetail {
  return {
    id: row.id,
    dateStart: row.date_start,
    dateEnd: row.date_end,
    visitsPerDay: row.visits_per_day,
    notes: row.notes,
    scaffold: row.scaffold,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  }
}

function mapBooking(row: BookingRow): PortalBookingDetail {
  return {
    id: row.id,
    serviceType: row.service_type,
    serviceLabel: serviceLabel(row.service_type),
    dateStart: row.date_start,
    dateEnd: row.date_end,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
    petIds: row.pet_ids ?? [],
  }
}

function addressState(client: PortalClientProfile | null): PortalChecklistState {
  if (!client) return 'missing'
  const hasLine = filled(client.addressLine1)
  const hasCity = filled(client.city)
  const hasPostal = filled(client.postalCode)
  if (hasLine && hasCity && hasPostal) return 'done'
  if (hasLine || hasCity || hasPostal || filled(client.state)) return 'partial'
  return 'missing'
}

function petsState(pets: PortalPetDetail[]): {
  state: PortalChecklistState
  detail: string
} {
  if (pets.length === 0) {
    return { state: 'missing', detail: 'No K9 / pets on file' }
  }
  const named = pets.filter((p) => filled(p.name))
  const withBreed = pets.filter((p) => filled(p.breed))
  const withNotes = pets.filter(
    (p) => filled(p.medicalNotes) || filled(p.behavioralNotes),
  )
  const detail = `${pets.length} pet${pets.length === 1 ? '' : 's'} · ${withBreed.length} with breed · ${withNotes.length} with notes`
  if (named.length === pets.length && (withBreed.length > 0 || withNotes.length > 0)) {
    return { state: 'done', detail }
  }
  if (named.length > 0) return { state: 'partial', detail }
  return { state: 'missing', detail }
}

function walkIntakeState(walk: PortalWalkIntakeDetail | null): {
  state: PortalChecklistState
  detail: string
} {
  if (!walk) {
    return { state: 'missing', detail: 'Walk intake not saved' }
  }
  if (walk.completedAt) {
    const bits = [
      walk.isAggressive == null
        ? null
        : walk.isAggressive
          ? 'aggressive: yes'
          : 'aggressive: no',
      walk.isCalm == null ? null : walk.isCalm ? 'calm: yes' : 'calm: no',
      walk.lovesPeople == null
        ? null
        : walk.lovesPeople
          ? 'loves people: yes'
          : 'loves people: no',
    ].filter(Boolean)
    return {
      state: 'done',
      detail: bits.length ? bits.join(' · ') : 'Walk intake complete',
    }
  }
  return { state: 'partial', detail: 'Walk intake started, not marked complete' }
}

function sittingIntakeState(sit: PortalSittingIntakeDetail | null): {
  state: PortalChecklistState
  detail: string
} {
  if (!sit) {
    return { state: 'missing', detail: 'Sitting intake not saved' }
  }
  const hasDates = Boolean(sit.dateStart && sit.dateEnd)
  const hasFreq = sit.visitsPerDay != null
  if (hasDates && hasFreq) {
    return {
      state: 'done',
      detail: `${sit.dateStart} → ${sit.dateEnd} · ${sit.visitsPerDay} visits/day`,
    }
  }
  if (hasDates || hasFreq || filled(sit.notes)) {
    return { state: 'partial', detail: 'Sitting intake incomplete' }
  }
  return { state: 'missing', detail: 'Sitting intake empty' }
}

function serviceKind(serviceType: string | null | undefined): 'walk' | 'sit' | 'other' {
  if (!serviceType) return 'other'
  const svc = getPortalService(serviceType)
  if (svc?.kind === 'walk') return 'walk'
  if (svc?.kind === 'sit') return 'sit'
  if (/walk/i.test(serviceType)) return 'walk'
  if (/sit/i.test(serviceType)) return 'sit'
  return 'other'
}

/** Build staff checklist of which portal steps / fields this client completed. */
export function buildPortalCompletionChecklist(input: {
  client: PortalClientProfile | null
  pets: PortalPetDetail[]
  waiver: PortalWaiverDetail | null
  walkIntake: PortalWalkIntakeDetail | null
  sittingIntake: PortalSittingIntakeDetail | null
  booking: PortalBookingDetail | null
}): PortalChecklistItem[] {
  const { client, pets, waiver, walkIntake, sittingIntake, booking } = input
  const kind = serviceKind(booking?.serviceType)
  const petCheck = petsState(pets)

  const items: PortalChecklistItem[] = [
    {
      id: 'profile',
      label: 'Profile onboarded',
      state: client?.onboardedAt && filled(client.fullName) ? 'done' : 'missing',
      detail: client?.onboardedAt
        ? `Onboarded ${client.onboardedAt.slice(0, 10)}`
        : 'Name / onboard missing',
    },
    {
      id: 'phone',
      label: 'Phone',
      state: filled(client?.phone) ? 'done' : 'missing',
      detail: client?.phone?.trim() || null,
    },
    {
      id: 'email',
      label: 'Email',
      state: filled(client?.email) ? 'done' : 'missing',
      detail: client?.email?.trim() || null,
    },
    {
      id: 'address',
      label: 'Service address',
      state: addressState(client),
      detail: formatPortalAddress(client) || null,
    },
    {
      id: 'emergency',
      label: 'Emergency contact',
      state:
        filled(client?.emergencyName) && filled(client?.emergencyPhone)
          ? 'done'
          : filled(client?.emergencyName) || filled(client?.emergencyPhone)
            ? 'partial'
            : 'missing',
      detail: [client?.emergencyName, client?.emergencyPhone]
        .filter((v) => filled(v))
        .join(' · ') || null,
    },
    {
      id: 'vet',
      label: 'Vet on file',
      state:
        filled(client?.vetName) || filled(client?.vetPhone) ? 'done' : 'missing',
      detail: [client?.vetName, client?.vetPhone]
        .filter((v) => filled(v))
        .join(' · ') || null,
    },
    {
      id: 'pets',
      label: 'K9 / pets on file',
      state: petCheck.state,
      detail: petCheck.detail,
    },
    {
      id: 'waiver',
      label: 'Care agreement signed',
      state: waiver ? 'done' : 'missing',
      detail: waiver
        ? `${waiver.version} · ${waiver.signedAt.slice(0, 10)}${
            waiver.signatureName ? ` · ${waiver.signatureName}` : ''
          }`
        : 'No signed care agreement found',
    },
  ]

  if (kind === 'walk' || walkIntake) {
    const walk = walkIntakeState(walkIntake)
    items.push({
      id: 'walk_intake',
      label: 'Walk intake / temperament',
      state: kind === 'walk' ? walk.state : walkIntake ? walk.state : 'na',
      detail: walk.detail,
    })
  } else if (kind === 'sit') {
    items.push({
      id: 'walk_intake',
      label: 'Walk intake / temperament',
      state: 'na',
      detail: 'Not required for this sitting request',
    })
  }

  if (kind === 'sit' || sittingIntake) {
    const sit = sittingIntakeState(sittingIntake)
    items.push({
      id: 'sitting_intake',
      label: 'Sitting intake',
      state: kind === 'sit' ? sit.state : sittingIntake ? sit.state : 'na',
      detail: sit.detail,
    })
  } else if (kind === 'walk') {
    items.push({
      id: 'sitting_intake',
      label: 'Sitting intake',
      state: 'na',
      detail: 'Not required for this walk request',
    })
  }

  items.push({
    id: 'booking',
    label: 'Booking request submitted',
    state: booking ? 'done' : 'missing',
    detail: booking
      ? `${booking.serviceLabel} · ${formatBookingDates(booking)}`
      : null,
  })

  return items
}

export function formatPortalAddress(
  client: PortalClientProfile | null | undefined,
): string {
  if (!client) return ''
  const cityState = [client.city, client.state].filter((p) => filled(p)).join(', ')
  const parts = [
    client.addressLine1,
    client.addressLine2,
    cityState || null,
    client.postalCode,
  ].filter((p) => filled(p))
  return parts.join(', ')
}

export function formatBookingDates(booking: {
  dateStart: string | null
  dateEnd: string | null
}): string {
  if (booking.dateStart && booking.dateEnd && booking.dateEnd !== booking.dateStart) {
    return `${booking.dateStart} → ${booking.dateEnd}`
  }
  if (booking.dateStart) return booking.dateStart
  return 'Dates TBD'
}

export function checklistStateLabel(state: PortalChecklistState): string {
  switch (state) {
    case 'done':
      return 'Done'
    case 'partial':
      return 'Partial'
    case 'na':
      return 'N/A'
    default:
      return 'Missing'
  }
}

/**
 * Load full portal client + intake + booking detail for staff Pending.
 * Requires staff PIN claim (`staff_access_active`) — same path as booking feed.
 */
export async function fetchStaffPortalClientDetail(
  clientUserId: string,
  bookingId: string | null,
): Promise<StaffPortalClientDetail> {
  const [
    clientRes,
    petsRes,
    walkRes,
    sitRes,
    waiverRes,
    bookingRes,
  ] = await Promise.all([
    supabase
      .from('portal_clients')
      .select(
        'user_id, full_name, email, phone, address_line1, address_line2, city, state, postal_code, emergency_name, emergency_phone, vet_name, vet_phone, referral_source, referral_detail, onboarded_at, created_at',
      )
      .eq('user_id', clientUserId)
      .maybeSingle(),
    supabase
      .from('portal_pets')
      .select(
        'id, name, species, breed, age_years, medical_notes, behavioral_notes, feeding_schedule, vet_name, vet_phone, photo_url',
      )
      .eq('client_user_id', clientUserId)
      .order('created_at', { ascending: true }),
    supabase
      .from('portal_walk_intakes')
      .select(
        'meet_and_greet_requested, meet_and_greet_notes, is_aggressive, is_calm, loves_people, medicine_relevant, medicine_notes, completed_at',
      )
      .eq('client_user_id', clientUserId)
      .maybeSingle(),
    supabase
      .from('portal_sitting_intakes')
      .select(
        'id, date_start, date_end, visits_per_day, notes, scaffold, completed_at, created_at',
      )
      .eq('client_user_id', clientUserId)
      .order('created_at', { ascending: false })
      .limit(1),
    supabase
      .from('portal_waivers')
      .select('version, signed_at, signature_name')
      .eq('client_user_id', clientUserId)
      .order('signed_at', { ascending: false })
      .limit(1),
    bookingId
      ? supabase
          .from('portal_bookings')
          .select(
            'id, service_type, date_start, date_end, notes, status, created_at, pet_ids',
          )
          .eq('id', bookingId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])

  if (clientRes.error) {
    throw new Error(clientRes.error.message || 'Could not load portal client')
  }
  // Soft-fail secondary tables so Chase still sees what we could load.
  if (petsRes.error) console.warn('portal pets unavailable:', petsRes.error.message)
  if (walkRes.error) console.warn('portal walk intake unavailable:', walkRes.error.message)
  if (sitRes.error) console.warn('portal sitting intake unavailable:', sitRes.error.message)
  if (waiverRes.error) console.warn('portal waiver unavailable:', waiverRes.error.message)
  if (bookingRes.error) console.warn('portal booking unavailable:', bookingRes.error.message)

  const client = clientRes.data ? mapClient(clientRes.data as ClientRow) : null
  const pets = ((petsRes.data as PetRow[] | null) ?? []).map(mapPet)
  const walkIntake = walkRes.data ? mapWalk(walkRes.data as WalkRow) : null
  const sitRow = ((sitRes.data as SitRow[] | null) ?? [])[0] ?? null
  const sittingIntake = sitRow ? mapSit(sitRow) : null
  const waiverRow = ((waiverRes.data as WaiverRow[] | null) ?? [])[0] ?? null
  const waiver = waiverRow
    ? {
        version: waiverRow.version,
        signedAt: waiverRow.signed_at,
        signatureName: waiverRow.signature_name,
      }
    : null
  const booking = bookingRes.data
    ? mapBooking(bookingRes.data as BookingRow)
    : null

  return {
    clientUserId,
    client,
    pets,
    waiver,
    walkIntake,
    sittingIntake,
    booking,
    checklist: buildPortalCompletionChecklist({
      client,
      pets,
      waiver,
      walkIntake,
      sittingIntake,
      booking,
    }),
  }
}
