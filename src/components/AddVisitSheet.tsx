import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import type {
  DayId,
  Household,
  NewVisitInput,
  ServiceType,
  SitCare,
  TimeWindow,
} from '../types'
import {
  expandsToPairedDaySlots,
  hardTimeForSlot,
} from '../lib/walkWindows'
import {
  SERVICE_TYPES,
  TIME_WINDOWS,
  resolveDuration,
  serviceIncludesFeeding,
  sitSlotsForVisitCount,
} from '../utils'

interface AddVisitSheetProps {
  open: boolean
  day: DayId
  dayLabel: string
  directory: Household[]
  onClose: () => void
  onSave: (input: NewVisitInput) => void
}

export function AddVisitSheet({
  open,
  dayLabel,
  directory,
  onClose,
  onSave,
}: AddVisitSheetProps) {
  const titleId = useId()
  const bookable = useMemo(
    () =>
      [...directory].sort((a, b) => a.name.localeCompare(b.name)),
    [directory],
  )

  const [householdId, setHouseholdId] = useState(bookable[0]?.id ?? '')
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('morning')
  const [hardTime, setHardTime] = useState('')
  const [serviceType, setServiceType] = useState<ServiceType>('walk')
  const [notes, setNotes] = useState('')
  const [feeding, setFeeding] = useState('')
  const [medication, setMedication] = useState('')
  const [letOut, setLetOut] = useState('')
  const [sitVisits, setSitVisits] = useState(3)

  const household = directory.find((h) => h.id === householdId)
  const dayStaySit =
    serviceType === 'pet_sit' && household?.sitStyle === 'day_stay'

  useEffect(() => {
    if (!open) return
    const first = bookable[0]
    setHouseholdId(first?.id ?? '')
    setTimeWindow('morning')
    setHardTime('')
    setServiceType(first?.defaultService ?? 'walk')
    setNotes('')
    setFeeding('')
    setMedication('')
    setLetOut('')
    setSitVisits(3)
  }, [open, bookable])

  useEffect(() => {
    if (!household) return
    setServiceType(household.defaultService)
    if (household.sitStyle === 'day_stay') {
      setHardTime((prev) => prev || '12–8')
      setTimeWindow('afternoon')
      return
    }
    const fromWindow = hardTimeForSlot(household, timeWindow)
    if (fromWindow) setHardTime(fromWindow)
  }, [householdId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!household || household.sitStyle === 'day_stay') return
    const fromWindow = hardTimeForSlot(household, timeWindow)
    if (fromWindow) setHardTime(fromWindow)
  }, [timeWindow, householdId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!household) return

    const durationMin = resolveDuration(household, serviceType)
    const resolvedPrice = household.typicalPrice ?? 0
    const sitCare: SitCare | undefined = serviceIncludesFeeding(serviceType)
      ? {
          feeding: feeding.trim() || undefined,
          medication: medication.trim() || undefined,
          letOut: letOut.trim() || undefined,
        }
      : undefined

    // Day-stay sits (e.g. Amy 12–8) or overnight house sit: one long entry
    if (
      serviceType === 'house_sit' ||
      (serviceType === 'pet_sit' && household.sitStyle === 'day_stay')
    ) {
      onSave({
        householdId: household.id,
        timeWindow,
        hardTime:
          hardTime.trim() ||
          (serviceType === 'house_sit' ? 'overnight' : '12–8'),
        durationMin,
        price: resolvedPrice,
        serviceType,
        notes:
          notes.trim() ||
          (serviceType === 'house_sit' ? 'Overnight house sit' : 'All-day stay'),
        sitCare,
        status: household.classification === 'core' ? 'confirmed' : 'requested',
        seriesId: `sit-${household.id}-${Date.now()}`,
      })
      onClose()
      return
    }

    // Pet sitting: create individual required visits (2–4), not one block
    if (serviceType === 'pet_sit') {
      const slots = sitSlotsForVisitCount(sitVisits)
      const seriesId = `sit-${household.id}-${Date.now()}`
      for (const slot of slots) {
        onSave({
          householdId: household.id,
          timeWindow: slot,
          hardTime: hardTime.trim() || undefined,
          durationMin,
          price: resolvedPrice,
          serviceType,
          notes: notes.trim() || undefined,
          sitCare,
          status: household.classification === 'core' ? 'confirmed' : 'requested',
          seriesId,
        })
      }
    } else if (expandsToPairedDaySlots(household)) {
      // Occasional Coco: booking a day → three walks paired with Molly’s bands
      const slots = household.recurringSlots ?? [
        'morning',
        'afternoon',
        'evening',
      ]
      const seriesId = `pair-${household.id}-${Date.now()}`
      for (const slot of slots) {
        onSave({
          householdId: household.id,
          timeWindow: slot,
          hardTime:
            hardTimeForSlot(household, slot) ||
            hardTime.trim() ||
            undefined,
          durationMin,
          price: resolvedPrice,
          serviceType,
          notes:
            notes.trim() ||
            `Paired with Molly · ${slot}${
              hardTimeForSlot(household, slot)
                ? ` · ${hardTimeForSlot(household, slot)}`
                : ''
            }`,
          status: 'requested',
          seriesId,
        })
      }
    } else {
      onSave({
        householdId: household.id,
        timeWindow,
        hardTime:
          hardTime.trim() ||
          hardTimeForSlot(household, timeWindow) ||
          undefined,
        durationMin,
        price: resolvedPrice,
        serviceType,
        notes: notes.trim() || undefined,
        status: household.classification === 'core' ? 'confirmed' : 'requested',
      })
    }
    onClose()
  }

  return (
    <div className="sheet-root" role="presentation">
      <button
        type="button"
        className="sheet-backdrop"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-header">
          <h2 id={titleId}>Add booking</h2>
          <p>Adds to {dayLabel}</p>
        </header>

        <form className="sheet-form" onSubmit={handleSubmit}>
          <label className="field">
            <span>Household</span>
            <select
              value={householdId}
              onChange={(e) => setHouseholdId(e.target.value)}
              required
            >
              {bookable.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.classification})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Service</span>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as ServiceType)}
            >
              {SERVICE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          {serviceType === 'house_sit' ? (
            <p className="field-hint">
              Overnight house sit — one stay entry (feeding fields included).
            </p>
          ) : null}

          {serviceType === 'pet_sit' && !dayStaySit ? (
            <label className="field">
              <span>Sit visits today (separate stretch entries)</span>
              <select
                value={sitVisits}
                onChange={(e) => setSitVisits(Number(e.target.value))}
              >
                <option value={2}>2 visits · morning & evening</option>
                <option value={3}>
                  3 visits · morning, afternoon, evening (default stretch)
                </option>
                <option value={4}>
                  4 visits · add late as needed
                </option>
              </select>
            </label>
          ) : serviceType === 'house_sit' || dayStaySit ? (
            <label className="field">
              <span>Time window</span>
              <select
                value={timeWindow}
                onChange={(e) =>
                  setTimeWindow(e.target.value as TimeWindow)
                }
              >
                {TIME_WINDOWS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="field">
              <span>Time window</span>
              <select
                value={timeWindow}
                onChange={(e) =>
                  setTimeWindow(e.target.value as TimeWindow)
                }
              >
                {TIME_WINDOWS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="field">
            <span>
              {dayStaySit ? 'Stay window' : 'Hard time (optional)'}
            </span>
            <input
              value={hardTime}
              onChange={(e) => setHardTime(e.target.value)}
              placeholder={dayStaySit ? '12–8' : '2:00 PM'}
            />
          </label>

          {serviceIncludesFeeding(serviceType) ? (
            <>
              <label className="field">
                <span>Feeding</span>
                <input
                  value={feeding}
                  onChange={(e) => setFeeding(e.target.value)}
                  placeholder="1 cup at dinner"
                />
              </label>
              <label className="field">
                <span>Medication</span>
                <input
                  value={medication}
                  onChange={(e) => setMedication(e.target.value)}
                  placeholder="None"
                />
              </label>
              <label className="field">
                <span>Let-out</span>
                <input
                  value={letOut}
                  onChange={(e) => setLetOut(e.target.value)}
                  placeholder="Yard break after meal"
                />
              </label>
            </>
          ) : null}

          <label className="field">
            <span>Notes</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Gate code, meds, let-out timing…"
            />
          </label>

          <div className="sheet-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save booking
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
