import { useEffect, useState, type FormEvent } from 'react'
import { clearDraft, loadDraft, saveDraft } from './drafts'
import { clientSupabase } from './supabase'
import { WALK_SERVICE } from './services'

interface WalkDraft {
  meetNotes: string
  isAggressive: '' | 'yes' | 'no'
  isCalm: '' | 'yes' | 'no'
  lovesPeople: '' | 'yes' | 'no'
  medicineRelevant: boolean
  medicineNotes: string
}

interface WalkIntakeScreenProps {
  onDone: () => void
  onBack: () => void
}

const DRAFT_KEY = 'walk-intake-v1'

export function WalkIntakeScreen({ onDone, onBack }: WalkIntakeScreenProps) {
  const draft = loadDraft<WalkDraft>(DRAFT_KEY)
  const [meetNotes, setMeetNotes] = useState(draft?.meetNotes ?? '')
  const [isAggressive, setIsAggressive] = useState<WalkDraft['isAggressive']>(
    draft?.isAggressive ?? '',
  )
  const [isCalm, setIsCalm] = useState<WalkDraft['isCalm']>(draft?.isCalm ?? '')
  const [lovesPeople, setLovesPeople] = useState<WalkDraft['lovesPeople']>(
    draft?.lovesPeople ?? '',
  )
  const [medicineRelevant, setMedicineRelevant] = useState(
    draft?.medicineRelevant ?? false,
  )
  const [medicineNotes, setMedicineNotes] = useState(draft?.medicineNotes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    saveDraft(DRAFT_KEY, {
      meetNotes,
      isAggressive,
      isCalm,
      lovesPeople,
      medicineRelevant,
      medicineNotes,
    })
  }, [
    meetNotes,
    isAggressive,
    isCalm,
    lovesPeople,
    medicineRelevant,
    medicineNotes,
  ])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!isAggressive || !isCalm || !lovesPeople) {
      setError('Please answer the three temperament questions.')
      return
    }
    if (medicineRelevant && !medicineNotes.trim()) {
      setError('Add the medicine details a walker needs, or mark medicine as not relevant.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { error: rpcErr } = await clientSupabase.rpc(
        'upsert_portal_walk_intake',
        {
          intake: {
            meetAndGreetRequested: true,
            meetAndGreetNotes: meetNotes.trim() || null,
            isAggressive: isAggressive === 'yes',
            isCalm: isCalm === 'yes',
            lovesPeople: lovesPeople === 'yes',
            medicineRelevant,
            medicineNotes: medicineRelevant ? medicineNotes.trim() : null,
          },
        },
      )
      if (rpcErr) throw rpcErr
      clearDraft(DRAFT_KEY)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save walk intake')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="portal-screen">
      <header className="portal-hero compact">
        <p className="brand-mark">Walk intake</p>
        <h1>{WALK_SERVICE.title}</h1>
        <p>
          We come see the dog first. Then a few temperament notes for the
          handler — nothing about food storage unless medicine matters.
        </p>
      </header>
      <div className="portal-card">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <form onSubmit={(e) => void onSubmit(e)}>
          <fieldset className="intake-block">
            <legend>Meet and greet</legend>
            <p className="card-lead">
              A handler comes to the house, meets you, and spends time with the
              dog before any walk is booked.
            </p>
            <label className="field">
              <span>Anything we should know before we come see the dog?</span>
              <textarea
                value={meetNotes}
                onChange={(e) => setMeetNotes(e.target.value)}
                placeholder="Gate, shy at the door, best time to visit…"
                rows={3}
              />
            </label>
          </fieldset>

          <fieldset className="intake-block">
            <legend>Temperament for the handler</legend>
            <YesNo
              label="Is the dog aggressive?"
              value={isAggressive}
              onChange={setIsAggressive}
            />
            <YesNo
              label="Is the dog calm?"
              value={isCalm}
              onChange={setIsCalm}
            />
            <YesNo
              label="Does the dog love people?"
              value={lovesPeople}
              onChange={setLovesPeople}
            />
          </fieldset>

          <fieldset className="intake-block">
            <legend>Medicine</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={medicineRelevant}
                onChange={(e) => {
                  setMedicineRelevant(e.target.checked)
                  if (!e.target.checked) setMedicineNotes('')
                }}
              />
              <span>
                Medicine information is relevant for walks (otherwise we skip
                it).
              </span>
            </label>
            {medicineRelevant ? (
              <label className="field">
                <span>What should the walker know about medicine?</span>
                <textarea
                  value={medicineNotes}
                  onChange={(e) => setMedicineNotes(e.target.value)}
                  rows={3}
                />
              </label>
            ) : null}
          </fieldset>

          <div className="actions">
            <button type="button" className="btn-ghost" onClick={onBack}>
              Back
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save walk intake'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}

function YesNo({
  label,
  value,
  onChange,
}: {
  label: string
  value: '' | 'yes' | 'no'
  onChange: (v: 'yes' | 'no') => void
}) {
  return (
    <div className="yesno">
      <span>{label}</span>
      <div className="yesno-row" role="group" aria-label={label}>
        <button
          type="button"
          className={value === 'yes' ? 'on' : ''}
          onClick={() => onChange('yes')}
        >
          Yes
        </button>
        <button
          type="button"
          className={value === 'no' ? 'on' : ''}
          onClick={() => onChange('no')}
        >
          No
        </button>
      </div>
    </div>
  )
}
