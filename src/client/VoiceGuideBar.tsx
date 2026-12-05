import { useEffect, useRef, useState } from 'react'
import {
  GUIDE_SCRIPTS,
  type GuideScene,
  type VoiceEngine,
  deleteChaseSample,
  describeDefaultVoice,
  getChaseSample,
  getVoiceEngine,
  isVoiceGuideEnabled,
  saveChaseSample,
  setVoiceEngine,
  setVoiceGuideEnabled,
  speakGuide,
  speechSupported,
  stopVoiceGuide,
} from './voiceGuide'

interface VoiceGuideBarProps {
  scene: GuideScene | null
  autoPlay?: boolean
}

export function VoiceGuideBar({ scene, autoPlay = true }: VoiceGuideBarProps) {
  const [enabled, setEnabled] = useState(() => isVoiceGuideEnabled())
  const [engine, setEngineState] = useState<VoiceEngine>(() => getVoiceEngine())
  const [supported] = useState(() => speechSupported())
  const [speaking, setSpeaking] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [hasChaseSample, setHasChaseSample] = useState(false)
  const [recording, setRecording] = useState(false)
  const [voiceLabel, setVoiceLabel] = useState('Generic synthetic TTS')
  const [status, setStatus] = useState<string | null>(null)
  const mediaRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])

  useEffect(() => {
    const refreshLabel = () => setVoiceLabel(describeDefaultVoice())
    refreshLabel()
    if (speechSupported()) {
      window.speechSynthesis.addEventListener('voiceschanged', refreshLabel)
      return () =>
        window.speechSynthesis.removeEventListener('voiceschanged', refreshLabel)
    }
  }, [])

  useEffect(() => {
    if (!scene) {
      setHasChaseSample(false)
      return
    }
    let cancelled = false
    void getChaseSample(scene).then((blob) => {
      if (!cancelled) setHasChaseSample(Boolean(blob))
    })
    return () => {
      cancelled = true
    }
  }, [scene, settingsOpen])

  useEffect(() => {
    if (!autoPlay || !scene || !enabled) return
    if (engine === 'synthetic' && !supported) return
    let cancelled = false
    setSpeaking(true)
    void speakGuide(scene).finally(() => {
      if (!cancelled) setSpeaking(false)
    })
    return () => {
      cancelled = true
      stopVoiceGuide()
      setSpeaking(false)
    }
  }, [scene, autoPlay, enabled, engine, supported])

  async function startRecording() {
    if (!scene) return
    setStatus(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        })
        void saveChaseSample(scene, blob).then(() => {
          setHasChaseSample(true)
          setStatus('Chase sample saved for this step (this device).')
        })
      }
      mediaRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch {
      setStatus('Microphone permission needed to record Chase’s voice.')
    }
  }

  function stopRecording() {
    mediaRef.current?.stop()
    mediaRef.current = null
    setRecording(false)
  }

  async function onUploadFile(file: File | null) {
    if (!scene || !file) return
    await saveChaseSample(scene, file)
    setHasChaseSample(true)
    setStatus(`Uploaded Chase sample for “${scene}”.`)
  }

  if (!supported && engine === 'synthetic') {
    return (
      <div className="voice-guide-bar muted-bar" role="note">
        Synthetic voice isn’t available in this browser — forms still work.
        You can still record Chase samples in settings when mic access exists.
      </div>
    )
  }

  return (
    <div
      className="voice-guide-bar"
      role="region"
      aria-label="Optional cheeky voice narrator"
    >
      <div className="voice-guide-copy">
        <strong>Little voice</strong>
        <span>
          {enabled
            ? speaking
              ? scene === 'release'
                ? 'Reading the fine print…'
                : 'Talking through this move…'
              : engine === 'chase'
                ? hasChaseSample
                  ? 'Chase sample · optional & skippable'
                  : 'Chase mode · no sample yet, using synthetic'
                : 'Synthetic TTS · cheeky script · skippable'
            : 'Muted'}
        </span>
      </div>
      <div className="voice-guide-actions">
        {scene ? (
          <button
            type="button"
            className="btn-ghost voice-btn"
            disabled={!enabled}
            onClick={() => {
              setSpeaking(true)
              void speakGuide(scene, { force: true }).finally(() =>
                setSpeaking(false),
              )
            }}
          >
            Say it again
          </button>
        ) : null}
        <button
          type="button"
          className="btn-ghost voice-btn"
          onClick={() => {
            stopVoiceGuide()
            setSpeaking(false)
          }}
        >
          Skip
        </button>
        <button
          type="button"
          className={`btn-ghost voice-btn${enabled ? ' on' : ''}`}
          aria-pressed={enabled}
          onClick={() => {
            const next = !enabled
            setVoiceGuideEnabled(next)
            setEnabled(next)
            if (!next) setSpeaking(false)
            else if (scene) {
              setSpeaking(true)
              void speakGuide(scene, { force: true }).finally(() =>
                setSpeaking(false),
              )
            }
          }}
        >
          {enabled ? 'Mute' : 'Unmute'}
        </button>
        <button
          type="button"
          className="btn-ghost voice-btn"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((o) => !o)}
        >
          Voice settings
        </button>
      </div>

      {settingsOpen ? (
        <div className="voice-settings">
          <p className="voice-settings-note">
            Default is a <strong>generic synthetic</strong> browser voice — not
            a celebrity or cloned voice. Cheeky script stays; the engine is
            plain TTS. Chase can optionally record or upload his own lines.
          </p>
          <p className="voice-settings-note dim">
            Now: {voiceLabel}
          </p>
          <div className="voice-engine-row" role="group" aria-label="Voice engine">
            <button
              type="button"
              className={`btn-ghost voice-btn${engine === 'synthetic' ? ' on' : ''}`}
              aria-pressed={engine === 'synthetic'}
              onClick={() => {
                setVoiceEngine('synthetic')
                setEngineState('synthetic')
                setStatus('Using generic synthetic TTS.')
              }}
            >
              Synthetic (default)
            </button>
            <button
              type="button"
              className={`btn-ghost voice-btn${engine === 'chase' ? ' on' : ''}`}
              aria-pressed={engine === 'chase'}
              onClick={() => {
                setVoiceEngine('chase')
                setEngineState('chase')
                setStatus(
                  'Chase voice mode — plays your recordings when present, otherwise synthetic.',
                )
              }}
            >
              Chase recordings
            </button>
          </div>

          {scene ? (
            <div className="chase-sample-panel">
              <p className="voice-settings-note">
                Sample for this step (<code>{scene}</code>):{' '}
                {hasChaseSample ? 'saved on this device' : 'none yet'}
              </p>
              <div className="voice-guide-actions">
                {!recording ? (
                  <button
                    type="button"
                    className="btn-ghost voice-btn"
                    onClick={() => void startRecording()}
                  >
                    Record Chase line
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost voice-btn on"
                    onClick={stopRecording}
                  >
                    Stop & save
                  </button>
                )}
                <label className="btn-ghost voice-btn upload-label">
                  Upload audio
                  <input
                    type="file"
                    accept="audio/*"
                    hidden
                    onChange={(e) => {
                      void onUploadFile(e.target.files?.[0] ?? null)
                      e.target.value = ''
                    }}
                  />
                </label>
                {hasChaseSample ? (
                  <button
                    type="button"
                    className="btn-ghost voice-btn"
                    onClick={() => {
                      if (!scene) return
                      void deleteChaseSample(scene).then(() => {
                        setHasChaseSample(false)
                        setStatus('Sample removed for this step.')
                      })
                    }}
                  >
                    Clear sample
                  </button>
                ) : null}
              </div>
              <p className="voice-settings-note dim">
                Tip: read the on-screen script aloud, or upload a take. Samples
                stay in this browser’s IndexedDB until we wire shared Storage.
              </p>
            </div>
          ) : null}

          {status ? <p className="voice-settings-status">{status}</p> : null}
        </div>
      ) : null}

      {enabled && scene ? (
        <p className="voice-guide-script" aria-live="polite">
          {GUIDE_SCRIPTS[scene]}
        </p>
      ) : null}
    </div>
  )
}
