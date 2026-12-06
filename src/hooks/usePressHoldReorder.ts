import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'

const HOLD_MS = 420
const CANCEL_MOVE_PX = 10
/** Edge band where intentional finger motion can scroll the page while dragging. */
const EDGE_PX = 72
/** Max pixels scrolled per pointermove while in the edge band (keeps scroll slow). */
const EDGE_SCROLL_MAX_PX = 6
/** Drop-target must beat the current by this much before switching (stability). */
const HIT_HYSTERESIS_PX = 14

export interface PressHoldReorderApi {
  draggingId: string | null
  overIndex: number | null
  armed: boolean
  getItemProps: (
    id: string,
    index: number,
  ) => {
    ref: (el: HTMLElement | null) => void
    onPointerDown: (e: ReactPointerEvent) => void
    onPointerMove: (e: ReactPointerEvent) => void
    onPointerUp: (e: ReactPointerEvent) => void
    onPointerCancel: (e: ReactPointerEvent) => void
    onContextMenu: (e: { preventDefault: () => void }) => void
    'data-reorder-id': string
    'data-dragging': boolean
    'data-drop-target': boolean
    className: string
    style: CSSProperties
  }
  listClassName: string
}

/**
 * Mobile-friendly press-and-hold reorder.
 * Scroll wins until the hold timer fires; only then do we capture the pointer
 * and freeze the page. During drag, the background stays still unless the
 * finger deliberately moves inside the top/bottom edge band — then we scroll
 * slowly (no overflow:hidden jump, no fast edge auto-scroll).
 */
export function usePressHoldReorder(opts: {
  itemIds: string[]
  disabled?: boolean
  holdMs?: number
  onReorder: (fromIndex: number, toIndex: number) => void
}): PressHoldReorderApi {
  const { itemIds, disabled = false, holdMs = HOLD_MS, onReorder } = opts
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const [armed, setArmed] = useState(false)

  const itemEls = useRef(new Map<string, HTMLElement>())
  const holdTimer = useRef<number | null>(null)
  const start = useRef<{
    id: string
    index: number
    x: number
    y: number
    pointerId: number
  } | null>(null)
  const draggingRef = useRef(false)
  const overRef = useRef<number | null>(null)
  const idsRef = useRef(itemIds)
  const onReorderRef = useRef(onReorder)
  const lockedScrollY = useRef(0)
  const lastPointerY = useRef<number | null>(null)
  const touchMoveBlocker = useRef<((e: TouchEvent) => void) | null>(null)

  idsRef.current = itemIds
  onReorderRef.current = onReorder

  const clearHoldTimer = useCallback(() => {
    if (holdTimer.current != null) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }, [])

  const unlockPageScroll = useCallback(() => {
    if (touchMoveBlocker.current) {
      document.removeEventListener('touchmove', touchMoveBlocker.current)
      touchMoveBlocker.current = null
    }
    const body = document.body
    const wasLocked = body.classList.contains('is-press-hold-dragging')
    body.classList.remove('is-press-hold-dragging')
    body.style.position = ''
    body.style.top = ''
    body.style.left = ''
    body.style.right = ''
    body.style.width = ''
    if (wasLocked) {
      window.scrollTo(0, lockedScrollY.current)
    }
    lastPointerY.current = null
  }, [])

  const lockPageScroll = useCallback(() => {
    // Freeze at the current offset without overflow:hidden (that jumps the
    // viewport on mobile when the scrollbar gutter / layout reflows).
    lockedScrollY.current = window.scrollY
    const body = document.body
    body.style.position = 'fixed'
    body.style.top = `-${lockedScrollY.current}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    body.classList.add('is-press-hold-dragging')

    // iOS still scrolls on touchmove unless the listener is non-passive.
    const blocker = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
    }
    touchMoveBlocker.current = blocker
    document.addEventListener('touchmove', blocker, { passive: false })
  }, [])

  /**
   * While dragging, only scroll when the finger is in an edge band AND moving
   * toward that edge. Rate is capped so it never auto-jumps.
   */
  const intentionalEdgeScroll = useCallback((clientY: number) => {
    const prevY = lastPointerY.current
    lastPointerY.current = clientY
    if (prevY == null) return

    const dy = clientY - prevY
    if (dy === 0) return

    const viewH = window.innerHeight
    let delta = 0

    if (clientY < EDGE_PX && dy < 0) {
      // Finger moving upward in the top band → scroll up slowly
      const depth = 1 - clientY / EDGE_PX
      delta = -Math.min(EDGE_SCROLL_MAX_PX, Math.abs(dy) * (0.35 + depth * 0.65))
    } else if (clientY > viewH - EDGE_PX && dy > 0) {
      // Finger moving downward in the bottom band → scroll down slowly
      const depth = 1 - (viewH - clientY) / EDGE_PX
      delta = Math.min(EDGE_SCROLL_MAX_PX, Math.abs(dy) * (0.35 + depth * 0.65))
    }

    if (delta === 0) return

    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    )
    const next = Math.max(0, Math.min(maxScroll, lockedScrollY.current + delta))
    if (next === lockedScrollY.current) return

    lockedScrollY.current = next
    document.body.style.top = `-${next}px`
  }, [])

  const reset = useCallback(() => {
    clearHoldTimer()
    draggingRef.current = false
    start.current = null
    overRef.current = null
    setDraggingId(null)
    setOverIndex(null)
    setArmed(false)
    unlockPageScroll()
  }, [clearHoldTimer, unlockPageScroll])

  useEffect(() => () => reset(), [reset])

  const hitIndex = useCallback((clientY: number): number | null => {
    const ids = idsRef.current
    let best: { index: number; dist: number } | null = null
    for (let i = 0; i < ids.length; i++) {
      const el = itemEls.current.get(ids[i]!)
      if (!el) continue
      const rect = el.getBoundingClientRect()
      const mid = rect.top + rect.height / 2
      const dist = Math.abs(clientY - mid)
      if (!best || dist < best.dist) best = { index: i, dist }
    }
    if (!best) return null

    // Keep the current drop target unless the finger clearly prefers another
    // row — avoids flicker / “jumping” placement while the finger is between
    // two tall visit cards.
    const current = overRef.current
    if (current != null && current !== best.index) {
      const currentEl = itemEls.current.get(ids[current]!)
      if (currentEl) {
        const rect = currentEl.getBoundingClientRect()
        const currentDist = Math.abs(clientY - (rect.top + rect.height / 2))
        if (currentDist - best.dist < HIT_HYSTERESIS_PX) {
          return current
        }
      }
    }
    return best.index
  }, [])

  const beginDrag = useCallback(
    (id: string, index: number, pointerId: number) => {
      draggingRef.current = true
      setDraggingId(id)
      setOverIndex(index)
      overRef.current = index
      setArmed(true)
      lockPageScroll()
      const el = itemEls.current.get(id)
      if (el) {
        // Apply immediately — don't wait for React to re-render touch-action.
        el.style.touchAction = 'none'
      }
      try {
        el?.setPointerCapture(pointerId)
      } catch {
        /* ignore */
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(12)
        } catch {
          /* ignore */
        }
      }
    },
    [lockPageScroll],
  )

  const onPointerDown = useCallback(
    (e: ReactPointerEvent, id: string, index: number) => {
      if (disabled) return
      if (e.button !== 0) return
      // Let interactive controls work without starting a hold
      const target = e.target as HTMLElement | null
      if (
        target?.closest(
          'button, a, input, textarea, select, label, [data-no-reorder]',
        )
      ) {
        return
      }

      clearHoldTimer()
      start.current = {
        id,
        index,
        x: e.clientX,
        y: e.clientY,
        pointerId: e.pointerId,
      }
      lastPointerY.current = e.clientY
      setArmed(false)

      holdTimer.current = window.setTimeout(() => {
        const s = start.current
        if (!s || s.id !== id) return
        beginDrag(id, index, s.pointerId)
      }, holdMs)
    },
    [beginDrag, clearHoldTimer, disabled, holdMs],
  )

  const onPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      const s = start.current
      if (!s) return

      const dx = e.clientX - s.x
      const dy = e.clientY - s.y

      if (!draggingRef.current) {
        // Finger moved before hold → treat as scroll; cancel arming
        if (Math.hypot(dx, dy) > CANCEL_MOVE_PX) {
          clearHoldTimer()
          start.current = null
          setArmed(false)
        }
        return
      }

      e.preventDefault()
      intentionalEdgeScroll(e.clientY)
      const next = hitIndex(e.clientY)
      if (next != null && next !== overRef.current) {
        overRef.current = next
        setOverIndex(next)
      }
    },
    [clearHoldTimer, hitIndex, intentionalEdgeScroll],
  )

  const onPointerUp = useCallback(
    (e: ReactPointerEvent) => {
      const s = start.current
      const wasDragging = draggingRef.current
      const from = s?.index ?? -1
      const to = overRef.current
      const id = s?.id

      if (wasDragging && id != null) {
        const el = itemEls.current.get(id)
        try {
          el?.releasePointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
        if (el) el.style.touchAction = ''
      }

      reset()

      if (wasDragging && from >= 0 && to != null && from !== to) {
        onReorderRef.current(from, to)
      }
    },
    [reset],
  )

  const getItemProps = useCallback(
    (id: string, index: number) => {
      const isDragging = draggingId === id
      const isTarget =
        draggingId != null && overIndex === index && draggingId !== id
      return {
        ref: (el: HTMLElement | null) => {
          if (el) itemEls.current.set(id, el)
          else itemEls.current.delete(id)
        },
        onPointerDown: (e: ReactPointerEvent) => onPointerDown(e, id, index),
        onPointerMove,
        onPointerUp,
        onPointerCancel: onPointerUp,
        onContextMenu: (e: { preventDefault: () => void }) => {
          // Long-press context menu fights hold-to-drag on mobile
          e.preventDefault()
        },
        'data-reorder-id': id,
        'data-dragging': isDragging,
        'data-drop-target': isTarget,
        className: [
          'press-hold-item',
          isDragging ? 'is-dragging' : '',
          isTarget ? 'is-drop-target' : '',
          armed && !draggingId ? 'is-arming' : '',
        ]
          .filter(Boolean)
          .join(' '),
        style: {
          touchAction: draggingId ? 'none' : 'pan-y',
          userSelect: draggingId ? 'none' : undefined,
          WebkitUserSelect: draggingId ? 'none' : undefined,
        } as CSSProperties,
      }
    },
    [
      armed,
      draggingId,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      overIndex,
    ],
  )

  return {
    draggingId,
    overIndex,
    armed,
    getItemProps,
    listClassName: draggingId ? 'press-hold-list is-reordering' : 'press-hold-list',
  }
}
