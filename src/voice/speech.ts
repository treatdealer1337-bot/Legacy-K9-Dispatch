/** Web Speech helpers — Chromium-friendly (SpeechRecognition + speechSynthesis) */

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

type SpeechRecognitionEventLike = {
  resultIndex: number
  results: ArrayLike<{
    isFinal: boolean
    0: { transcript: string }
  }>
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSpeechAvailable(): boolean {
  return Boolean(getRecognitionCtor())
}

export function isSpeechSynthesisAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

let activeRecognition: SpeechRecognitionLike | null = null

export function startListening(handlers: {
  onInterim?: (text: string) => void
  onFinal?: (text: string) => void
  onError?: (message: string) => void
  onEnd?: () => void
}): { stop: () => void } | null {
  const Ctor = getRecognitionCtor()
  if (!Ctor) {
    handlers.onError?.('Voice not supported in this browser. Use Chrome or Edge.')
    return null
  }

  stopListening()
  cancelSpeak()

  const recognition = new Ctor()
  activeRecognition = recognition
  recognition.lang = 'en-US'
  recognition.continuous = true
  recognition.interimResults = true
  recognition.maxAlternatives = 1

  let finalBits: string[] = []

  recognition.onresult = (event) => {
    let interim = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i]
      const piece = result[0]?.transcript ?? ''
      if (result.isFinal) {
        finalBits.push(piece.trim())
        handlers.onFinal?.(finalBits.join(' ').trim())
      } else {
        interim += piece
      }
    }
    const interimFull = [...finalBits, interim].join(' ').trim()
    if (interimFull) handlers.onInterim?.(interimFull)
  }

  recognition.onerror = (event) => {
    if (event.error === 'aborted' || event.error === 'no-speech') return
    handlers.onError?.(
      event.error === 'not-allowed'
        ? 'Microphone permission blocked.'
        : `Voice error: ${event.error}`,
    )
  }

  recognition.onend = () => {
    if (activeRecognition === recognition) activeRecognition = null
    handlers.onEnd?.()
  }

  try {
    recognition.start()
  } catch {
    handlers.onError?.('Could not start listening.')
    activeRecognition = null
    return null
  }

  return {
    stop: () => {
      try {
        recognition.stop()
      } catch {
        /* already stopped */
      }
    },
  }
}

export function stopListening(): void {
  if (!activeRecognition) return
  try {
    activeRecognition.stop()
  } catch {
    try {
      activeRecognition.abort()
    } catch {
      /* ignore */
    }
  }
  activeRecognition = null
}

export function speak(text: string): void {
  if (!isSpeechSynthesisAvailable() || !text.trim()) return
  cancelSpeak()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = 'en-US'
  utter.rate = 1.02
  window.speechSynthesis.speak(utter)
}

export function cancelSpeak(): void {
  if (!isSpeechSynthesisAvailable()) return
  window.speechSynthesis.cancel()
}

/** True when the phrase is an explicit confirm */
export function isConfirmPhrase(text: string): boolean {
  const t = text.trim().toLowerCase()
  return /^(yes|yeah|yep|confirm|confirmed|do it|go ahead|ok|okay)\b/.test(t)
}

/** True when the phrase dismisses the proposal */
export function isDismissPhrase(text: string): boolean {
  const t = text.trim().toLowerCase()
  return /^(no|nope|cancel|dismiss|never ?mind|stop)\b/.test(t)
}
