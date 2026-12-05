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
 * and suppress native scroll / text selection.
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

  idsRef.current = itemIds
  onReorderRef.current = onReorder

  const clearHoldTimer = useCallback(() => {
    if (holdTimer.current != null) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }, [])

  const reset = useCallback(() => {
    clearHoldTimer()
    draggingRef.current = false
    start.current = null
    overRef.current = null
    setDraggingId(null)
    setOverIndex(null)
    setArmed(false)
    document.body.classList.remove('is-press-hold-dragging')
  }, [clearHoldTimer])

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
    return best?.index ?? null
  }, [])

  const beginDrag = useCallback((id: string, index: number, pointerId: number) => {
    draggingRef.current = true
    setDraggingId(id)
    setOverIndex(index)
    overRef.current = index
    setArmed(true)
    document.body.classList.add('is-press-hold-dragging')
    const el = itemEls.current.get(id)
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
  }, [])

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
      const next = hitIndex(e.clientY)
      if (next != null && next !== overRef.current) {
        overRef.current = next
        setOverIndex(next)
      }
    },
    [clearHoldTimer, hitIndex],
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
