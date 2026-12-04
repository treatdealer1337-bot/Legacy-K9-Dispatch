import { useEffect, useState, type FormEvent } from 'react'
import { clearDraft, loadDraft, saveDraft } from './drafts'
import { guessClientIp, type PortalWaiverDoc } from './portalApi'
import { clientSupabase } from './supabase'

interface WaiverScreenProps {
  waiver: PortalWaiverDoc
  onSigned: () => void
  onBack?: () => void
}

export function WaiverScreen({ waiver, onSigned, onBack }: WaiverScreenProps) {
  const draft = loadDraft<{ name: string; agreed: boolean }>(
    `waiver:${waiver.version}`,
  )
  const [name, setName] = useState(draft?.name ?? '')
  const [agreed, setAgreed] = useState(draft?.agreed ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    saveDraft(`waiver:${waiver.version}`, { name, agreed })
  }, [name, agreed, waiver.version])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!agreed) {
      setError('Check the box to agree before signing.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const ip = await guessClientIp()
      const { error: rpcErr } = await clientSupabase.rpc('sign_portal_waiver', {
        p_version: waiver.version,
        p_signature_name: name.trim(),
        p_ip: ip,
        p_user_agent: navigator.userAgent,
        p_signature_blob: null,
      })
      if (rpcErr) throw rpcErr
      clearDraft(`waiver:${waiver.version}`)
      onSigned()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save signature')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="portal-screen">
      <header className="portal-hero compact">
        <h1>Care agreement</h1>
        <p>
          Please read and sign. New visits can’t be requested until this is
          done.
        </p>
      </header>
      <div className="portal-card">
        <h2 className="waiver-title">{waiver.title}</h2>
        <p className="waiver-meta">Version {waiver.version}</p>
        <div className="consent-scroll waiver-body">{waiver.body}</div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <form onSubmit={(e) => void onSubmit(e)}>
          <label className="check">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>I have read and agree to this agreement.</span>
          </label>
          <label className="field">
            <span>Type your full name to sign</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
            />
          </label>
          <div className="actions">
            {onBack ? (
              <button
                type="button"
                className="btn-ghost"
                onClick={onBack}
                disabled={busy}
              >
                Back
              </button>
            ) : null}
            <button
              type="submit"
              className="btn-primary"
              disabled={busy || !agreed || !name.trim()}
            >
              {busy ? 'Signing…' : 'Sign & continue'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
