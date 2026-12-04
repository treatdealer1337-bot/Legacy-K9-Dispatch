import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { directory } from '../src/data/directory.ts'
import { seedVisits } from '../src/data/seed.ts'
import { createId } from '../src/utils.ts'

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf('=')
      return [line.slice(0, i), line.slice(i + 1)]
    }),
)

const sb = createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_PUBLISHABLE_KEY!)

await sb.from('households').delete().eq('id', 'hh-test')

const byHousehold = new Map(directory.map((h) => [h.id, h]))
const hhRows = [...byHousehold.values()].map((h) => ({ id: h.id, payload: h }))
for (let i = 0; i < hhRows.length; i += 40) {
  const { error } = await sb.from('households').upsert(hhRows.slice(i, i + 40))
  if (error) throw error
}

const visitRows = seedVisits.map((v) => ({
  id: v.id,
  week_number: v.weekNumber,
  day: v.day,
  payload: v,
}))
{
  const { error } = await sb.from('visits').upsert(visitRows)
  if (error) throw error
}

const byId = Object.fromEntries([...byHousehold.entries()])
const logs = seedVisits.map((v) => ({
  id: createId('log'),
  at: new Date().toISOString(),
  source: 'seed' as const,
  visitId: v.id,
  summary: `Loaded ${byId[v.householdId]?.name ?? v.householdId} · W${v.weekNumber} ${v.day} ${v.timeWindow} (${v.status})`,
}))

const logRows = logs.map((e) => ({
  id: e.id,
  at: e.at,
  source: e.source,
  summary: e.summary,
  visit_id: e.visitId,
  payload: e,
}))
{
  const { error } = await sb.from('change_log').upsert(logRows)
  if (error) throw error
}

const counts = await Promise.all([
  sb.from('households').select('*', { count: 'exact', head: true }),
  sb.from('visits').select('*', { count: 'exact', head: true }),
  sb.from('change_log').select('*', { count: 'exact', head: true }),
])

console.log({
  households: counts[0].count,
  visits: counts[1].count,
  change_log: counts[2].count,
  errors: counts.map((c) => c.error?.message ?? null),
})
