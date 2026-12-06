import { clientSupabase } from './supabase'

export interface PortalClient {
  user_id: string
  full_name: string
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
  /** Present after referral migration; optional until SQL is applied. */
  referral_source?: string | null
  referral_detail?: string | null
  onboarded_at: string | null
}

export interface PortalPet {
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

export interface PortalBooking {
  id: string
  service_type: string
  date_start: string | null
  date_end: string | null
  notes: string | null
  status: string
  created_at: string
}

export interface PortalWalkIntake {
  client_user_id: string
  meet_and_greet_requested: boolean
  meet_and_greet_notes: string | null
  is_aggressive: boolean | null
  is_calm: boolean | null
  loves_people: boolean | null
  medicine_relevant: boolean
  medicine_notes: string | null
  completed_at: string | null
}

export interface PortalSittingIntake {
  id: string
  client_user_id: string
  date_start: string | null
  date_end: string | null
  visits_per_day: 2 | 3 | 4 | null
  notes: string | null
  scaffold: boolean
  completed_at: string | null
}

export interface PortalSittingDay {
  id: string
  sitting_intake_id: string
  service_date: string
  visits_planned: number
  visits_completed: number
  status: string
}

export interface PortalWaiverDoc {
  version: string
  title: string
  body: string
  effectiveAt: string
}

export interface PortalHome {
  ok: boolean
  signedIn: boolean
  userId: string
  /** False until Chase’s invite is redeemed (grandfathered clients count as invited). */
  invited?: boolean
  client: PortalClient | null
  onboarded: boolean
  waiver: PortalWaiverDoc | null
  waiverSigned: boolean
  canBook: boolean
  pets: PortalPet[]
  bookings: PortalBooking[]
  servicesSelectable?: boolean
  walkIntake?: PortalWalkIntake | null
  sittingIntake?: PortalSittingIntake | null
  sittingDays?: PortalSittingDay[]
}

export async function fetchPortalHome(): Promise<PortalHome> {
  const { data, error } = await clientSupabase.rpc('get_portal_home')
  if (error) throw error
  return data as PortalHome
}

export async function guessClientIp(): Promise<string | null> {
  try {
    const ctrl = new AbortController()
    const t = window.setTimeout(() => ctrl.abort(), 2500)
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: ctrl.signal,
    })
    window.clearTimeout(t)
    if (!res.ok) return null
    const json = (await res.json()) as { ip?: string }
    return json.ip ?? null
  } catch {
    return null
  }
}
