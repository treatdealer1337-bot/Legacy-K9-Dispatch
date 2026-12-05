/**
 * Smoke checks for press-hold reschedule pure helpers (no bundler).
 * Mirrors src/lib/manualReschedule.ts algorithms used by the UI.
 * Run: node scripts/verify-press-hold-reschedule.mjs
 */
import assert from 'node:assert/strict'

const WINDOW_ORDER = { morning: 0, afternoon: 1, evening: 2, late: 3 }
const WINDOW_START_MIN = {
  morning: 8 * 60,
  afternoon: 12 * 60,
  evening: 17 * 60,
  late: 20 * 60,
}
const WINDOW_END_MIN = {
  morning: 12 * 60,
  afternoon: 17 * 60,
  evening: 20 * 60,
  late: 22 * 60 + 30,
}

function reorderList(list, fromIndex, toIndex) {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return [...list]
  }
  const next = [...list]
  const [item] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, item)
  return next
}

function inferWindowAtIndex(ordered, index, fallback) {
  const prev = ordered[index - 1]
  const next = ordered[index + 1]
  if (prev && next && prev.timeWindow === next.timeWindow) return prev.timeWindow
  if (prev) return prev.timeWindow
  if (next) return next.timeWindow
  return fallback
}

function withRouteOrder(ordered, partner) {
  return ordered.map((v, i) => ({
    ...v,
    routeOrder: { ...v.routeOrder, [partner]: i },
  }))
}

function applyPersonalReorder({ ordered, fromIndex, toIndex, partner }) {
  if (fromIndex === toIndex) return null
  const moved = ordered[fromIndex]
  const reordered = reorderList(ordered, fromIndex, toIndex)
  const inferred = inferWindowAtIndex(reordered, toIndex, moved.timeWindow)
  const windowChanged = inferred !== moved.timeWindow
  const withWindow = reordered.map((v, i) =>
    i === toIndex && windowChanged ? { ...v, timeWindow: inferred } : v,
  )
  const stamped = withRouteOrder(withWindow, partner)
  return { ordered: stamped, windowChanged, movedVisitId: moved.id }
}

assert.deepEqual(reorderList(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a'])
assert.deepEqual(reorderList(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b'])

const ordered = [
  { id: 'v1', timeWindow: 'morning', routeOrder: {} },
  { id: 'v2', timeWindow: 'morning', routeOrder: {} },
  { id: 'v3', timeWindow: 'afternoon', routeOrder: {} },
]

const personal = applyPersonalReorder({
  ordered,
  fromIndex: 0,
  toIndex: 2,
  partner: 'Chase',
})
assert.equal(personal.ordered[2].id, 'v1')
assert.equal(personal.ordered[2].timeWindow, 'afternoon')
assert.equal(personal.windowChanged, true)
assert.equal(personal.ordered[0].routeOrder.Chase, 0)
assert.equal(personal.ordered[2].routeOrder.Chase, 2)
assert.equal(WINDOW_ORDER.morning < WINDOW_ORDER.afternoon, true)
assert.equal(WINDOW_START_MIN.morning < WINDOW_END_MIN.morning, true)

console.log('verify-press-hold-reschedule: ok')
