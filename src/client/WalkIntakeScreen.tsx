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
type Step = 0 | 1 | 2 | 3 | 4

export function WalkIntakeScreen({ onDone, onBack }: WalkIntakeScreenProps) {
  const draft = loadDraft<WalkDraft>(DRAFT_KEY)
  const [step, setStep] = useState<Step>(0)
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

  function validateStep(current: Step): string | null {
    if (current === 1 && !isAggressive) return 'Please answer yes or no.'
    if (current === 2 && !isCalm) return 'Please answer yes or no.'
    if (current === 3 && !lovesPeople) return 'Please answer yes or no.'
    if (current === 4 && medicineRelevant && !medicineNotes.trim()) {
      return 'Add the medicine details a walker needs, or mark medicine as not relevant.'
    }
    return null
  }

  function goNext() {
    const problem = validateStep(step)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setStep((s) => (s < 4 ? ((s + 1) as Step) : s))
  }

  async function saveIntake() {
    const problem = validateStep(4)
    if (problem) {
      setError(problem)
      return
    }
    if (!isAggressive || !isCalm || !lovesPeople) {
      setError('Please answer the temperament questions.')
      setStep(1)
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

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (step < 4) {
      goNext()
      return
    }
    void saveIntake()
  }

  const stepTitle =
    step === 0
      ? 'Meet and greet'
      : step === 1
        ? 'Temperament'
        : step === 2
          ? 'Temperament'
          : step === 3
            ? 'Temperament'
            : 'Medicine'

  return (
    <section className="portal-screen">
      <header className="portal-hero compact">
        <p className="brand-mark">Walk intake · {step + 1} of 5</p>
        <h1>{WALK_SERVICE.title}</h1>
        <p>{stepTitle}</p>
      </header>
      <div className="portal-card">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <form onSubmit={(e) => void onSubmit(e)}>
          {step === 0 ? (
            <fieldset className="intake-block">
              <legend>Meet and greet</legend>
              <p className="card-lead">
                A handler comes to the house, meets you, and spends time with
                the dog before any walk is booked.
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
          ) : null}

          {step === 1 ? (
            <YesNo
              label="Is the dog aggressive?"
              value={isAggressive}
              onChange={setIsAggressive}
            />
          ) : null}

          {step === 2 ? (
            <YesNo
              label="Is the dog calm?"
              value={isCalm}
              onChange={setIsCalm}
            />
          ) : null}

          {step === 3 ? (
            <YesNo
              label="Does the dog love people?"
              value={lovesPeople}
              onChange={setLovesPeople}
            />
          ) : null}

          {step === 4 ? (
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
          ) : null}

          <div className="actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setError(null)
                if (step === 0) onBack()
                else setStep((s) => (s - 1) as Step)
              }}
            >
              Back
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy
                ? 'Saving…'
                : step < 4
                  ? 'Continue'
                  : 'Save walk intake'}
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
