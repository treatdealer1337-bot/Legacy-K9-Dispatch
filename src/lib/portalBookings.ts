import { getPortalService } from '../client/services'
import { supabase } from './supabase'

/** Staff-facing portal booking request awaiting Confirm / Reject. */
export interface StaffPortalBooking {
  id: string
  clientUserId: string
  clientName: string
  serviceType: string
  serviceLabel: string
  dateStart: string | null
  dateEnd: string | null
  notes: string | null
  status: string
  createdAt: string
}

type BookingRow = {
  id: string
  client_user_id: string
  service_type: string
  date_start: string | null
  date_end: string | null
  notes: string | null
  status: string
  created_at: string
}

type ClientRow = {
  user_id: string
  full_name: string | null
}

function serviceLabel(serviceType: string): string {
  return getPortalService(serviceType)?.title ?? serviceType.replace(/_/g, ' ')
}

function mapRow(
  row: BookingRow,
  clientNameById: Record<string, string>,
): StaffPortalBooking {
  return {
    id: row.id,
    clientUserId: row.client_user_id,
    clientName: clientNameById[row.client_user_id] || 'Portal client',
    serviceType: row.service_type,
    serviceLabel: serviceLabel(row.service_type),
    dateStart: row.date_start,
    dateEnd: row.date_end,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
  }
}

/**
 * Load requested portal bookings for the staff Pending queue.
 * Needs an authenticated session with staff_access_active() (PIN claim).
 * Returns [] when staff portal access is unavailable — never invents demo rows.
 */
export async function fetchRequestedPortalBookings(): Promise<StaffPortalBooking[]> {
  const { data, error } = await supabase
    .from('portal_bookings')
    .select(
      'id, client_user_id, service_type, date_start, date_end, notes, status, created_at',
    )
    .eq('status', 'requested')
    .order('created_at', { ascending: true })

  if (error) {
    // Common when board is pure anon / staff claim missing — treat as empty feed.
    console.warn('portal bookings feed unavailable:', error.message)
    return []
  }

  const rows = (data as BookingRow[] | null) ?? []
  if (rows.length === 0) return []

  const clientIds = [...new Set(rows.map((r) => r.client_user_id))]
  const { data: clients, error: clientErr } = await supabase
    .from('portal_clients')
    .select('user_id, full_name')
    .in('user_id', clientIds)

  if (clientErr) {
    console.warn('portal client names unavailable:', clientErr.message)
  }

  const clientNameById: Record<string, string> = {}
  for (const c of (clients as ClientRow[] | null) ?? []) {
    const name = c.full_name?.trim()
    if (name) clientNameById[c.user_id] = name
  }

  return rows.map((row) => mapRow(row, clientNameById))
}

export type PortalBookingDecision = 'confirmed' | 'cancelled'

/** Confirm or reject a portal booking request (staff RLS / staff_access). */
export async function setPortalBookingStatus(
  bookingId: string,
  status: PortalBookingDecision,
): Promise<void> {
  const { error } = await supabase
    .from('portal_bookings')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', bookingId)

  if (error) {
    throw new Error(error.message || 'Could not update portal booking')
  }
}
