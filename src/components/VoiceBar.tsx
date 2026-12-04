import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import type { VoiceProposal } from '../types'
import {
  cancelSpeak,
  isConfirmPhrase,
  isDismissPhrase,
  isSpeechAvailable,
  speak,
  startListening,
  stopListening,
} from '../voice/speech'

interface VoiceBarProps {
  proposal: VoiceProposal | null
  error: string | null
  onParse: (raw: string) => void
  onConfirm: () => void
  onDismiss: () => void
}

export function VoiceBar({
  proposal,
  error,
  onParse,
  onConfirm,
  onDismiss,
}: VoiceBarProps) {
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [micError, setMicError] = useState<string | null>(null)
  const speechOk = isSpeechAvailable()
  const holdingRef = useRef(false)
  const finalRef = useRef('')
  const proposalRef = useRef(proposal)
  proposalRef.current = proposal

  // Speak read-back whenever a new proposal appears; listen for yes/no
  useEffect(() => {
    if (!proposal) return
    speak(proposal.summary)

    if (!speechOk) return

    const session = startListening({
      onFinal: (phrase) => {
        if (isConfirmPhrase(phrase)) {
          stopListening()
          cancelSpeak()
          onConfirm()
        } else if (isDismissPhrase(phrase)) {
          stopListening()
          cancelSpeak()
          onDismiss()
        }
      },
      onError: (message) => setMicError(message),
    })

    return () => {
      session?.stop()
      stopListening()
    }
  }, [proposal?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      stopListening()
      cancelSpeak()
    }
  }, [])

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    onParse(text.trim())
    setText('')
  }

  function beginHold(e: PointerEvent<HTMLButtonElement>) {
    if (!speechOk) {
      setMicError('Voice not supported in this browser. Use Chrome or Edge, or type below.')
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    holdingRef.current = true
    finalRef.current = ''
    setInterim('')
    setMicError(null)
    cancelSpeak()
    setListening(true)

    startListening({
      onInterim: (t) => {
        if (holdingRef.current) setInterim(t)
      },
      onFinal: (t) => {
        finalRef.current = t
        if (holdingRef.current) setInterim(t)
      },
      onError: (message) => {
        setMicError(message)
        setListening(false)
        holdingRef.current = false
      },
      onEnd: () => {
        if (!holdingRef.current) setListening(false)
      },
    })
  }

  function endHold(e: PointerEvent<HTMLButtonElement>) {
    if (!holdingRef.current) return
    holdingRef.current = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    stopListening()
    setListening(false)

    const uttered = (finalRef.current || interim).trim()
    setInterim('')
    if (uttered) onParse(uttered)
  }

  function confirmTap() {
    cancelSpeak()
    stopListening()
    onConfirm()
  }

  function dismissTap() {
    cancelSpeak()
    stopListening()
    onDismiss()
  }

  return (
    <section className="voice-bar" aria-label="Voice dispatcher">
      <div className="voice-dispatcher">
        <button
          type="button"
          className={`ptt-btn${listening ? ' listening' : ''}${!speechOk ? ' disabled' : ''}`}
          aria-pressed={listening}
          aria-label={listening ? 'Listening — release to send' : 'Hold to talk'}
          onPointerDown={beginHold}
          onPointerUp={endHold}
          onPointerCancel={endHold}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span className="ptt-pulse" aria-hidden="true" />
          <span className="ptt-label">
            {listening ? 'Listening…' : 'Hold to talk'}
          </span>
          <span className="ptt-hint">
            {speechOk
              ? 'Release to parse — confirm before anything is saved'
              : 'Mic unavailable — type below'}
          </span>
        </button>

        {(interim || listening) && (
          <p className="voice-interim" aria-live="polite">
            {interim || '…'}
          </p>
        )}
      </div>

      <form className="voice-form" onSubmit={handleSubmit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Or type: "walk Winnie and Willow Wednesday at 11 AM"'
          aria-label="Voice command text"
        />
        <button type="submit" className="btn-primary voice-go">
          Parse
        </button>
      </form>

      {micError ? <p className="voice-error">{micError}</p> : null}
      {error ? <p className="voice-error">{error}</p> : null}

      {proposal ? (
        <div className="voice-proposal">
          <p className="voice-summary">{proposal.summary}</p>
          {proposal.warnings.length > 0 ? (
            <ul className="flag-list">
              {proposal.warnings.map((w) => (
                <li key={w} className="flag flag-warn">
                  {w}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="voice-hint">
            Say “yes” or tap Confirm — nothing is written until then.
          </p>
          <div className="sheet-actions voice-actions">
            <button type="button" className="btn-ghost" onClick={dismissTap}>
              Dismiss
            </button>
            <button type="button" className="btn-primary" onClick={confirmTap}>
              Confirm
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
