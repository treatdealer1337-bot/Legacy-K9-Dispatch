import { useEffect, useState, type FormEvent } from 'react'
import { clearDraft, loadDraft, saveDraft } from './drafts'
import { clientSupabase } from './supabase'

interface OnboardDraft {
  fullName: string
  phone: string
  addressLine1: string
  city: string
  state: string
  postalCode: string
  emergencyName: string
  emergencyPhone: string
  vetName: string
  vetPhone: string
}

interface OnboardScreenProps {
  email: string | null
  initial?: Partial<OnboardDraft> | null
  onDone: () => void
}

const DRAFT_KEY = 'onboard-v1'
type Step = 0 | 1 | 2

const STEP_COPY: Record<Step, { title: string; lead: string }> = {
  0: {
    title: 'About you',
    lead: 'So we can reach you.',
  },
  1: {
    title: 'Your home',
    lead: 'Where we meet you and your pets.',
  },
  2: {
    title: 'Emergency & vet',
    lead: 'Who to call if something comes up.',
  },
}

export function OnboardScreen({ email, initial, onDone }: OnboardScreenProps) {
  const draft = loadDraft<OnboardDraft>(DRAFT_KEY)
  const [step, setStep] = useState<Step>(0)
  const [fullName, setFullName] = useState(
    initial?.fullName || draft?.fullName || '',
  )
  const [phone, setPhone] = useState(initial?.phone || draft?.phone || '')
  const [addressLine1, setAddressLine1] = useState(
    initial?.addressLine1 || draft?.addressLine1 || '',
  )
  const [city, setCity] = useState(initial?.city || draft?.city || '')
  const [state, setState] = useState(initial?.state || draft?.state || 'MD')
  const [postalCode, setPostalCode] = useState(
    initial?.postalCode || draft?.postalCode || '',
  )
  const [emergencyName, setEmergencyName] = useState(
    initial?.emergencyName || draft?.emergencyName || '',
  )
  const [emergencyPhone, setEmergencyPhone] = useState(
    initial?.emergencyPhone || draft?.emergencyPhone || '',
  )
  const [vetName, setVetName] = useState(
    initial?.vetName || draft?.vetName || '',
  )
  const [vetPhone, setVetPhone] = useState(
    initial?.vetPhone || draft?.vetPhone || '',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    saveDraft(DRAFT_KEY, {
      fullName,
      phone,
      addressLine1,
      city,
      state,
      postalCode,
      emergencyName,
      emergencyPhone,
      vetName,
      vetPhone,
    })
  }, [
    fullName,
    phone,
    addressLine1,
    city,
    state,
    postalCode,
    emergencyName,
    emergencyPhone,
    vetName,
    vetPhone,
  ])

  function validateStep(current: Step): string | null {
    if (current === 0) {
      if (!fullName.trim()) return 'Add your name.'
      if (!phone.trim()) return 'Add a phone number.'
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
    setStep((s) => (s < 2 ? ((s + 1) as Step) : s))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (step < 2) {
      goNext()
      return
    }
    const problem = validateStep(0)
    if (problem) {
      setError(problem)
      setStep(0)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { error: rpcErr } = await clientSupabase.rpc('upsert_portal_client', {
        profile: {
          fullName: fullName.trim(),
          email,
          phone: phone.trim(),
          addressLine1: addressLine1.trim(),
          city: city.trim(),
          state: state.trim(),
          postalCode: postalCode.trim(),
          emergencyName: emergencyName.trim(),
          emergencyPhone: emergencyPhone.trim(),
          vetName: vetName.trim(),
          vetPhone: vetPhone.trim(),
        },
      })
      if (rpcErr) throw rpcErr
      clearDraft(DRAFT_KEY)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile')
    } finally {
      setBusy(false)
    }
  }

  const copy = STEP_COPY[step]

  return (
    <section className="portal-screen">
      <header className="portal-hero compact">
        <p className="brand-mark">Step {step + 1} of 3</p>
        <h1>{copy.title}</h1>
        <p>{copy.lead}</p>
      </header>
      <div className="portal-card">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="draft-hint">Your answers save as you type.</p>
        <form onSubmit={(e) => void onSubmit(e)}>
          {step === 0 ? (
            <>
              <label className="field">
                <span>Your name</span>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  autoComplete="name"
                />
              </label>
              <label className="field">
                <span>Phone</span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  inputMode="tel"
                  autoComplete="tel"
                />
              </label>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <label className="field">
                <span>Street address</span>
                <input
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  autoComplete="street-address"
                />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>City</span>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    autoComplete="address-level2"
                  />
                </label>
                <label className="field">
                  <span>State</span>
                  <input
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    autoComplete="address-level1"
                  />
                </label>
                <label className="field">
                  <span>ZIP</span>
                  <input
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    autoComplete="postal-code"
                  />
                </label>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <label className="field">
                <span>Emergency contact name</span>
                <input
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Emergency contact phone</span>
                <input
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  inputMode="tel"
                />
              </label>
              <label className="field">
                <span>Vet name</span>
                <input
                  value={vetName}
                  onChange={(e) => setVetName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Vet phone</span>
                <input
                  value={vetPhone}
                  onChange={(e) => setVetPhone(e.target.value)}
                  inputMode="tel"
                />
              </label>
            </>
          ) : null}

          <div className="actions">
            {step > 0 ? (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setError(null)
                  setStep((s) => (s - 1) as Step)
                }}
              >
                Back
              </button>
            ) : null}
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy
                ? 'Saving…'
                : step < 2
                  ? 'Continue'
                  : 'Save profile'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
