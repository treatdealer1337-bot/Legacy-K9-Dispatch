import { useEffect, useState, type FormEvent } from 'react'
import { DateRangeCalendar } from './DateRangeCalendar'
import { compareDateKeys } from './dateKeys'
import { clearDraft, loadDraft, saveDraft } from './drafts'
import {
  HANDLER_SITTING_CHECKLIST_DEFERRED,
  SITTING_FREQUENCY,
  SITTING_FREQUENCY_ORDER,
  SITTING_SERVICE,
  type SittingVisitsPerDay,
} from './services'
import { clientSupabase } from './supabase'

interface SitDraft {
  dateStart: string
  dateEnd: string
  visitsPerDay: SittingVisitsPerDay | null
  notes: string
}

interface SittingIntakeScreenProps {
  onDone: () => void
  onBack: () => void
}

const DRAFT_KEY = 'sitting-intake-v1'

export function SittingIntakeScreen({
  onDone,
  onBack,
}: SittingIntakeScreenProps) {
  const draft = loadDraft<SitDraft>(DRAFT_KEY)
  const [dateStart, setDateStart] = useState(draft?.dateStart ?? '')
  const [dateEnd, setDateEnd] = useState(draft?.dateEnd ?? '')
  const [visitsPerDay, setVisitsPerDay] = useState<SittingVisitsPerDay | null>(
    draft?.visitsPerDay ?? null,
  )
  const [notes, setNotes] = useState(draft?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    saveDraft(DRAFT_KEY, { dateStart, dateEnd, visitsPerDay, notes })
  }, [dateStart, dateEnd, visitsPerDay, notes])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!visitsPerDay) {
      setError('Choose 2, 3, or 4 visits per day.')
      return
    }
    if ((dateStart && !dateEnd) || (!dateStart && dateEnd)) {
      setError('Pick both a sit start and sit end on the calendar.')
      return
    }
    if (dateStart && dateEnd && compareDateKeys(dateEnd, dateStart) < 0) {
      setError('Sit end must be on or after sit start.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { error: rpcErr } = await clientSupabase.rpc(
        'upsert_portal_sitting_intake',
        {
          intake: {
            dateStart: dateStart || null,
            dateEnd: dateEnd || null,
            visitsPerDay,
            notes: notes.trim() || null,
          },
        },
      )
      if (rpcErr) throw rpcErr
      clearDraft(DRAFT_KEY)
      onDone()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save sitting intake',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="portal-screen">
      <header className="portal-hero compact">
        <p className="brand-mark sit">Pet-sitting intake</p>
        <h1>{SITTING_SERVICE.title}</h1>
        <p>
          In-home care for dogs, cats, and other pets — same intake whether you
          chose dog sitting or cat sitting on home. Start with your sit dates
          and how many visits you need each day.
        </p>
      </header>

      <div className="portal-card sit-card">
        <h2>How often we come each day</h2>
        <p className="card-lead">
          Pick one category. Every calendar day of the sit is tracked on its
          own, with that many visits — for dogs, cats, birds, rabbits, and
          other pets on your profile.
        </p>
        <div className="freq-list" role="radiogroup" aria-label="Visits per day">
          {SITTING_FREQUENCY_ORDER.map((n) => {
            const freq = SITTING_FREQUENCY[n]
            const on = visitsPerDay === n
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={on}
                className={`freq-card${on ? ' on' : ''}`}
                onClick={() => setVisitsPerDay(n)}
              >
                <strong>{freq.label}</strong>
                <span className="freq-cadence">{freq.cadence}</span>
                <span>{freq.detail}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="portal-card sit-card">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="scaffold-note">
          More sitting details can be added before your sit begins.
          {HANDLER_SITTING_CHECKLIST_DEFERRED
            ? ' Handlers record visit notes during each visit.'
            : ''}
        </p>
        <form onSubmit={(e) => void onSubmit(e)}>
          <div className="sit-dates-block">
            <h3 className="sit-dates-title">Sit dates</h3>
            <p className="card-lead">
              Tap a start day, then an end day. A multi-day or multi-week sit
              creates one tracked day for each date in this range — for dogs,
              cats, and other pets on your profile.
            </p>
            <DateRangeCalendar
              start={dateStart}
              end={dateEnd}
              onChange={({ start, end }) => {
                setDateStart(start)
                setDateEnd(end)
              }}
            />
          </div>
          <label className="field">
            <span>Notes (optional)</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Travel dates, house access, litter notes, or anything else we should know."
            />
          </label>
          <div className="actions">
            <button type="button" className="btn-ghost" onClick={onBack}>
              Back
            </button>
            <button type="submit" className="btn-sit" disabled={busy}>
              {busy ? 'Saving…' : 'Save sitting intake'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
