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

export function OnboardScreen({ email, initial, onDone }: OnboardScreenProps) {
  const draft = loadDraft<OnboardDraft>(DRAFT_KEY)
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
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

  return (
    <section className="portal-screen">
      <header className="portal-hero compact">
        <h1>About you</h1>
        <p>So we can reach you and care for your pets safely.</p>
      </header>
      <div className="portal-card">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="draft-hint">Your answers save as you type.</p>
        <form onSubmit={(e) => void onSubmit(e)}>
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
          <div className="actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Continue'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
