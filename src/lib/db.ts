import { directory as seedDirectory } from '../data/directory'
import {
  isK9TestSeedVisitId,
  mergeK9TestSeedVisits,
  seedVisits,
} from '../data/seed'
import type { ChangeLogEntry, ChangeSource, Household, Visit } from '../types'
import { createId } from '../utils'
import { supabase } from './supabase'

/** PostgREST / Supabase errors are plain objects, not `Error` instances. */
function throwDb(error: {
  message?: string
  code?: string
  hint?: string
  details?: string
} | null) {
  if (!error) return
  const parts = [
    error.message || 'Database request failed',
    error.code ? `[${error.code}]` : null,
    error.hint,
    error.details,
  ].filter(Boolean)
  throw new Error(parts.join(' — '))
}

type HouseholdRow = { id: string; payload: Household }
type VisitRow = {
  id: string
  week_number: number
  day: string
  payload: Visit
}
type ChangeLogRow = {
  id: string
  at: string
  source: string
  summary: string
  visit_id: string | null
  payload: ChangeLogEntry
}

function buildSeedLog(
  visits: Visit[],
  directory: Household[],
): ChangeLogEntry[] {
  const byId = Object.fromEntries(directory.map((h) => [h.id, h]))
  return visits.map((v) => ({
    id: createId('log'),
    at: new Date().toISOString(),
    source: 'seed' as const,
    visitId: v.id,
    summary: `Loaded ${byId[v.householdId]?.name ?? v.householdId} · W${v.weekNumber} ${v.day} ${v.timeWindow} (${v.status})`,
  }))
}

export async function loadBoard(): Promise<{
  directory: Household[]
  visits: Visit[]
  changeLog: ChangeLogEntry[]
  seeded: boolean
}> {
  const [hhRes, visitRes, logRes] = await Promise.all([
    supabase.from('households').select('id, payload'),
    supabase.from('visits').select('id, week_number, day, payload'),
    supabase
      .from('change_log')
      .select('id, at, source, summary, visit_id, payload')
      .order('at', { ascending: true }),
  ])

  throwDb(hhRes.error)
  throwDb(visitRes.error)
  throwDb(logRes.error)

  let households = (hhRes.data as HouseholdRow[] | null) ?? []
  let visitRows = (visitRes.data as VisitRow[] | null) ?? []
  let logRows = (logRes.data as ChangeLogRow[] | null) ?? []
  let seeded = false

  // Seed missing slices independently (partial remote state is common on first boot)
  if (households.length === 0) {
    await seedHouseholds()
    households = uniqueHouseholds(seedDirectory).map((h) => ({
      id: h.id,
      payload: h,
    }))
    seeded = true
  }
  if (visitRows.length === 0) {
    // Remote seed is production-safe schedule only (no badge-demo rows).
    await seedVisitsRemote()
    visitRows = seedVisits.map((v) => ({
      id: v.id,
      week_number: v.weekNumber,
      day: v.day,
      payload: v,
    }))
    seeded = true
  }
  if (logRows.length === 0 && visitRows.length > 0) {
    const logs = buildSeedLog(
      visitRows.map((r) => r.payload),
      households.map((r) => r.payload),
    )
    await seedChangeLog(logs)
    logRows = logs.map((e) => ({
      id: e.id,
      at: e.at,
      source: e.source,
      summary: e.summary,
      visit_id: e.visitId ?? null,
      payload: e,
    }))
    seeded = true
  }

  return {
    directory: households.map((r) => r.payload),
    // Client-only merge of gated badge-demo rows; production builds are a no-op.
    visits: mergeK9TestSeedVisits(visitRows.map((r) => r.payload)),
    changeLog: logRows.map((r) => r.payload ?? rowToLog(r)),
    seeded,
  }
}

function rowToLog(r: ChangeLogRow): ChangeLogEntry {
  return {
    id: r.id,
    at: r.at,
    source: r.source as ChangeSource,
    summary: r.summary,
    visitId: r.visit_id ?? undefined,
  }
}

function uniqueHouseholds(list: Household[]): Household[] {
  const map = new Map<string, Household>()
  for (const h of list) map.set(h.id, h)
  return [...map.values()]
}

async function seedHouseholds() {
  const hhRows = uniqueHouseholds(seedDirectory).map((h) => ({
    id: h.id,
    payload: h,
  }))
  // Chunk large directory upserts to avoid payload limits
  const chunk = 40
  for (let i = 0; i < hhRows.length; i += chunk) {
    const { error } = await supabase
      .from('households')
      .upsert(hhRows.slice(i, i + chunk))
    throwDb(error)
  }
}

async function seedVisitsRemote() {
  const visitRows = seedVisits.map((v) => ({
    id: v.id,
    week_number: v.weekNumber,
    day: v.day,
    payload: v,
  }))
  const { error } = await supabase.from('visits').upsert(visitRows)
  throwDb(error)
}

async function seedChangeLog(logs: ChangeLogEntry[]) {
  const logRows = logs.map((e) => ({
    id: e.id,
    at: e.at,
    source: e.source,
    summary: e.summary,
    visit_id: e.visitId ?? null,
    payload: e,
  }))
  const { error } = await supabase.from('change_log').upsert(logRows)
  throwDb(error)
}

export async function upsertVisit(visit: Visit) {
  // Badge-demo rows stay client-only so Approve never lands them in live DB.
  if (isK9TestSeedVisitId(visit.id)) return
  const { error } = await supabase.from('visits').upsert({
    id: visit.id,
    week_number: visit.weekNumber,
    day: visit.day,
    payload: visit,
    updated_at: new Date().toISOString(),
  })
  throwDb(error)
}

export async function deleteVisit(id: string) {
  if (isK9TestSeedVisitId(id)) return
  const { error } = await supabase.from('visits').delete().eq('id', id)
  throwDb(error)
}

export async function upsertHousehold(household: Household) {
  const { error } = await supabase.from('households').upsert({
    id: household.id,
    payload: household,
    updated_at: new Date().toISOString(),
  })
  throwDb(error)
}

export async function insertChangeLog(entry: ChangeLogEntry) {
  if (entry.visitId && isK9TestSeedVisitId(entry.visitId)) return
  const { error } = await supabase.from('change_log').insert({
    id: entry.id,
    at: entry.at,
    source: entry.source,
    summary: entry.summary,
    visit_id: entry.visitId ?? null,
    payload: entry,
  })
  throwDb(error)
}

export function subscribeBoard(handlers: {
  onHousehold: (h: Household) => void
  onVisit: (v: Visit) => void
  onVisitDeleted?: (id: string) => void
  onLog: (e: ChangeLogEntry) => void
}) {
  const channel = supabase
    .channel('dispatch-board')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'households' },
      (payload) => {
        const row = payload.new as HouseholdRow | null
        if (row?.payload) handlers.onHousehold(row.payload)
      },
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'visits' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const old = payload.old as { id?: string } | null
          if (old?.id) handlers.onVisitDeleted?.(old.id)
          return
        }
        const row = payload.new as VisitRow | null
        if (row?.payload) handlers.onVisit(row.payload)
      },
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'change_log' },
      (payload) => {
        const row = payload.new as ChangeLogRow | null
        if (!row) return
        handlers.onLog(row.payload ?? rowToLog(row))
      },
    )
    .subscribe()

  return () => {
    void supabase.removeChannel(channel)
  }
}
