import { useMemo, useState } from 'react'
import {
  addMonths,
  compareDateKeys,
  formatDateKeyLabel,
  holidaysInRange,
  monthTitle,
  parseDateKey,
  startOfMonth,
  toDateKey,
} from './dateKeys'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const

export interface DateRangeCalendarProps {
  start: string
  end: string
  onChange: (next: { start: string; end: string }) => void
  /** Optional earliest selectable day (YYYY-MM-DD). */
  minDate?: string
  id?: string
}

type PickPhase = 'start' | 'end'

/**
 * Visual sit-date range picker: tap start, then end. Same one-tap feel as
 * visits-per-day cards — no typed date fields required.
 */
export function DateRangeCalendar({
  start,
  end,
  onChange,
  minDate,
  id = 'sit-range-cal',
}: DateRangeCalendarProps) {
  const initialMonth = useMemo(() => {
    const fromStart = parseDateKey(start)
    if (fromStart) return startOfMonth(fromStart)
    const fromMin = minDate ? parseDateKey(minDate) : null
    if (fromMin) return startOfMonth(fromMin)
    return startOfMonth(new Date())
  }, [start, minDate])

  const [viewMonth, setViewMonth] = useState(initialMonth)
  const [phase, setPhase] = useState<PickPhase>(start && !end ? 'end' : 'start')

  const holidays = useMemo(() => {
    if (!start || !end) return []
    return holidaysInRange(start, end)
  }, [start, end])

  const cells = useMemo(() => buildMonthCells(viewMonth), [viewMonth])

  function selectDay(key: string) {
    if (minDate && compareDateKeys(key, minDate) < 0) return

    if (phase === 'start' || !start) {
      onChange({ start: key, end: '' })
      setPhase('end')
      return
    }

    if (compareDateKeys(key, start) < 0) {
      // Earlier than start → new start; wait for end.
      onChange({ start: key, end: '' })
      setPhase('end')
      return
    }

    onChange({ start, end: key })
    setPhase('start')
  }

  function clearRange() {
    onChange({ start: '', end: '' })
    setPhase('start')
  }

  const rangeReady = Boolean(start && end)
  const pickingEnd = phase === 'end' && Boolean(start) && !end

  return (
    <div className="date-range-cal" id={id}>
      <div className="date-range-cal-summary" aria-live="polite">
        {rangeReady ? (
          <p>
            <strong>Sit range</strong>
            <span>
              {formatDateKeyLabel(start)} → {formatDateKeyLabel(end)}
            </span>
          </p>
        ) : pickingEnd ? (
          <p>
            <strong>Start</strong>
            <span>{formatDateKeyLabel(start)} · tap the end date</span>
          </p>
        ) : start ? (
          <p>
            <strong>Start</strong>
            <span>{formatDateKeyLabel(start)}</span>
          </p>
        ) : (
          <p>
            <strong>Pick dates</strong>
            <span>Tap a start day, then an end day</span>
          </p>
        )}
        {start || end ? (
          <button type="button" className="btn-ghost tiny" onClick={clearRange}>
            Clear
          </button>
        ) : null}
      </div>

      <div className="date-range-cal-nav">
        <button
          type="button"
          className="btn-ghost tiny"
          aria-label="Previous month"
          onClick={() => setViewMonth((m) => addMonths(m, -1))}
        >
          ‹
        </button>
        <h3>{monthTitle(viewMonth)}</h3>
        <button
          type="button"
          className="btn-ghost tiny"
          aria-label="Next month"
          onClick={() => setViewMonth((m) => addMonths(m, 1))}
        >
          ›
        </button>
      </div>

      <div
        className="date-range-cal-grid"
        role="grid"
        aria-label="Sit date calendar"
      >
        <div className="date-range-cal-weekdays" role="row">
          {WEEKDAYS.map((label) => (
            <span key={label} role="columnheader">
              {label}
            </span>
          ))}
        </div>
        <div className="date-range-cal-days" role="rowgroup">
          {cells.map((cell, index) => {
            if (!cell) {
              return (
                <span
                  key={`pad-${viewMonth.getFullYear()}-${viewMonth.getMonth()}-${index}`}
                  className="date-range-cal-pad"
                />
              )
            }
            const key = cell
            const disabled = Boolean(
              minDate && compareDateKeys(key, minDate) < 0,
            )
            const isStart = key === start
            const isEnd = key === end
            const inRange =
              Boolean(start && end) &&
              compareDateKeys(key, start) >= 0 &&
              compareDateKeys(key, end) <= 0
            const className = [
              'date-range-cal-day',
              isStart || isEnd ? 'is-endpoint' : '',
              inRange ? 'is-in-range' : '',
              isStart ? 'is-start' : '',
              isEnd ? 'is-end' : '',
              disabled ? 'is-disabled' : '',
            ]
              .filter(Boolean)
              .join(' ')

            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                className={className}
                disabled={disabled}
                aria-pressed={isStart || isEnd || inRange}
                aria-label={formatDateKeyLabel(key)}
                onClick={() => selectDay(key)}
              >
                {Number(key.slice(8))}
              </button>
            )
          })}
        </div>
      </div>

      {holidays.length > 0 ? (
        <div className="date-range-cal-holiday" role="status">
          <strong>Holiday in your sit</strong>
          <span>
            {holidays.map((h) => h.name).join(', ')}
            {' — '}
            Legacy K9 may confirm a holiday rate with you before visits count
            toward earnings. No public holiday price is listed here.
          </span>
        </div>
      ) : null}
    </div>
  )
}

function buildMonthCells(viewMonth: Date): (string | null)[] {
  const first = startOfMonth(viewMonth)
  const year = first.getFullYear()
  const month = first.getMonth()
  const startPad = first.getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (string | null)[] = []
  for (let i = 0; i < startPad; i++) cells.push(null)
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(toDateKey(new Date(year, month, day, 12, 0, 0, 0)))
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}
