import { useMemo, useState, type FormEvent } from 'react'
import {
  ONBOARDING_HELP_PAGE,
  ONBOARDING_VIDEO_PATH,
  accessTicketDraft,
  buildChaseMailto,
  isAccountAccessBlocker,
  type HelpTicketInput,
} from './helpSupport'
import { clientSupabase } from './supabase'

interface HelpTroubleControlProps {
  /** Current auth error / flash context (drives access escalation). */
  contextError?: string | null
  /** Prefill contact when known (signed-in email or typed signup email). */
  contactEmail?: string
  /** Compact placement under auth form vs home footer. */
  placement?: 'auth' | 'home'
  /** True when a session exists — enables in-app ticket RPC. */
  signedIn?: boolean
  reporterName?: string
}

export function HelpTroubleControl({
  contextError = null,
  contactEmail = '',
  placement = 'auth',
  signedIn = false,
  reporterName = '',
}: HelpTroubleControlProps) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const accessBlock = useMemo(
    () => isAccountAccessBlocker(contextError),
    [contextError],
  )

  const draft = useMemo(
    () =>
      accessTicketDraft({
        email: contactEmail,
        errorMessage: contextError,
      }),
    [contactEmail, contextError],
  )

  function ticketPayload(input: HelpTicketInput) {
    return {
      title: input.title,
      body: input.body,
      category: input.category ?? 'other',
      reporterName: input.reporterName || reporterName || (signedIn ? 'Client' : 'Guest'),
      reporterContact: input.reporterContact || contactEmail || null,
      agentEligible: Boolean(input.escalateToAgent),
      escalateToAgent: Boolean(input.escalateToAgent),
      userAgent:
        typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      path:
        typeof window !== 'undefined' ? window.location.pathname : undefined,
      payload: {
        routeTo: 'chase_first',
        escalateToAgentIfAccessBlocked: Boolean(input.escalateToAgent),
        accessBlocker: accessBlock,
        contextError: contextError || null,
      },
    }
  }

  async function submitTicket(input: HelpTicketInput) {
    const ticket = ticketPayload(input)
    if (signedIn) {
      const { error: rpcErr } = await clientSupabase.rpc('submit_support_ticket', {
        ticket,
      })
      if (rpcErr) throw rpcErr
      return 'rpc'
    }

    const { error: guestErr } = await clientSupabase.rpc(
      'submit_guest_support_ticket',
      { ticket },
    )
    if (!guestErr) return 'guest-rpc'

    // Guest RPC may not be applied yet — fall back to mailto Chase.
    const subject = input.escalateToAgent
      ? `[Legacy K9 ACCESS] ${input.title} — escalate to agent if needed`
      : `[Legacy K9 help] ${input.title}`
    window.location.href = buildChaseMailto({
      subject,
      body: input.body,
    })
    return 'mailto'
  }

  async function onSendTicket(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      const extra = note.trim()
      const body = extra ? `${draft.body}\n\nClient note:\n${extra}` : draft.body
      const channel = await submitTicket({
        title: draft.title,
        body,
        category: accessBlock ? 'access' : 'other',
        escalateToAgent: accessBlock,
        reporterName,
        reporterContact: contactEmail,
      })
      if (channel === 'mailto') {
        setFlash(
          accessBlock
            ? 'Opening a message to Chase. Access blockers should escalate to an agent.'
            : 'Opening a message to Chase.',
        )
      } else {
        setFlash(
          accessBlock
            ? 'Ticket sent to Chase. Access blockers are flagged for agent escalation.'
            : 'Ticket sent to Chase.',
        )
        setNote('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send ticket')
    } finally {
      setBusy(false)
    }
  }

  function messageChaseDirect() {
    const subject = accessBlock
      ? '[Legacy K9 ACCESS] Having trouble signing in — please escalate to agent if needed'
      : '[Legacy K9] Having trouble in the client portal'
    const body = [
      draft.body,
      note.trim() ? `\nClient note:\n${note.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    window.location.href = buildChaseMailto({ subject, body })
  }

  return (
    <div
      className={`help-trouble ${placement === 'home' ? 'help-trouble-home' : ''}`}
    >
      <button
        type="button"
        className="help-trouble-toggle"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v)
          setError(null)
          setFlash(null)
        }}
      >
        Having trouble?
      </button>

      {open ? (
        <div className="help-trouble-panel" role="region" aria-label="Help">
          <p className="help-trouble-lead">
            Tickets go to Chase first. If account creation or sign-in is blocked,
            we flag the ticket for agent escalation.
          </p>

          {accessBlock && contextError ? (
            <p className="help-trouble-flag" role="status">
              Access blocker detected: {contextError}
            </p>
          ) : null}

          <div className="help-trouble-links">
            <a className="btn-ghost solid" href={ONBOARDING_HELP_PAGE}>
              Onboarding walkthrough
            </a>
            <a
              className="btn-ghost solid"
              href={ONBOARDING_VIDEO_PATH}
              target="_blank"
              rel="noreferrer"
            >
              Open video
            </a>
            <button
              type="button"
              className="btn-ghost solid"
              onClick={messageChaseDirect}
            >
              Message Chase
            </button>
          </div>

          <form className="help-trouble-form" onSubmit={(e) => void onSendTicket(e)}>
            <label className="field">
              <span>
                {signedIn
                  ? 'Describe the problem (ticket to Chase)'
                  : 'Optional note for Chase (opens email)'}
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder={
                  accessBlock
                    ? 'e.g. Email not confirmed / rate limit when creating account'
                    : 'What were you trying to do?'
                }
              />
            </label>
            <div className="actions">
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy
                  ? 'Sending…'
                  : signedIn
                    ? accessBlock
                      ? 'Send access ticket'
                      : 'Send ticket'
                    : 'Email ticket to Chase'}
              </button>
            </div>
          </form>

          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          {flash ? <p className="flash">{flash}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
