import { useEffect, useRef, useState, type FormEvent } from 'react'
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
  const listeningRef = useRef(false)
  const finalRef = useRef('')
  const interimRef = useRef('')
  const proposalRef = useRef(proposal)
  proposalRef.current = proposal

  // Speak read-back whenever a new proposal appears; listen for yes/no
  useEffect(() => {
    if (!proposal) return
    // End any command capture so confirm/dismiss can take the mic
    listeningRef.current = false
    setListening(false)
    setInterim('')
    interimRef.current = ''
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
      listeningRef.current = false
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

  function beginListening() {
    if (!speechOk) {
      setMicError(
        'Voice not supported in this browser. Use Chrome or Edge, or type below.',
      )
      return
    }
    listeningRef.current = true
    finalRef.current = ''
    interimRef.current = ''
    setInterim('')
    setMicError(null)
    cancelSpeak()
    setListening(true)
    openMicSession()
  }

  function openMicSession() {
    startListening({
      onInterim: (t) => {
        if (!listeningRef.current) return
        interimRef.current = t
        setInterim(t)
      },
      onFinal: (t) => {
        if (!listeningRef.current) return
        finalRef.current = t
        interimRef.current = t
        setInterim(t)
      },
      onError: (message) => {
        setMicError(message)
        listeningRef.current = false
        setListening(false)
      },
      onEnd: () => {
        // Chromium often ends on a pause even with continuous=true —
        // keep the toggle session alive until the user stops.
        if (listeningRef.current) {
          openMicSession()
          return
        }
        setListening(false)
      },
    })
  }

  function finishListening() {
    if (!listeningRef.current && !listening) return
    listeningRef.current = false
    stopListening()
    setListening(false)

    const uttered = (finalRef.current || interimRef.current || interim).trim()
    setInterim('')
    interimRef.current = ''
    if (uttered) onParse(uttered)
  }

  function toggleListening() {
    if (listeningRef.current) {
      finishListening()
    } else {
      beginListening()
    }
  }

  function confirmTap() {
    cancelSpeak()
    stopListening()
    listeningRef.current = false
    setListening(false)
    onConfirm()
  }

  function dismissTap() {
    cancelSpeak()
    stopListening()
    listeningRef.current = false
    setListening(false)
    onDismiss()
  }

  return (
    <section className="voice-bar" aria-label="Voice dispatcher">
      <div className="voice-dispatcher">
        <button
          type="button"
          className={`ptt-btn${listening ? ' listening' : ''}${!speechOk ? ' disabled' : ''}`}
          aria-pressed={listening}
          aria-label={
            listening ? 'Listening — tap to stop' : 'Tap to talk'
          }
          onClick={toggleListening}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span className="ptt-pulse" aria-hidden="true" />
          <span className="ptt-label">
            {listening ? 'Listening…' : 'Tap to talk'}
          </span>
          <span className="ptt-hint">
            {speechOk
              ? listening
                ? 'Tap again or Done to parse — confirm before anything is saved'
                : 'Tap to start — tap again or Done when finished'
              : 'Mic unavailable — type below'}
          </span>
        </button>

        {listening ? (
          <button
            type="button"
            className="btn-primary voice-done"
            onClick={finishListening}
          >
            Done
          </button>
        ) : null}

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
