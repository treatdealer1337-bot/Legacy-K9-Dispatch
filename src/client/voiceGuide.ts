/**
 * Optional cheeky portal narrator.
 * Default engine: generic browser synthetic TTS (Web Speech API) — never a
 * celebrity / cloned voice. Optional "Chase" mode plays recorded samples.
 */

export type GuideScene =
  | 'welcome'
  | 'intake'
  | 'release'
  | 'profile'
  | 'library'
  | 'reserve'
  | 'done'
  | 'join'

/** synthetic = browser TTS (default). chase = recorded/uploaded samples. */
export type VoiceEngine = 'synthetic' | 'chase'

const PREF_KEY = 'l9k-voice-guide'
const SEEN_KEY = 'l9k-voice-guide-seen'
const ENGINE_KEY = 'l9k-voice-engine'
const SAMPLE_DB = 'l9k-chase-voice'
const SAMPLE_STORE = 'samples'

export const GUIDE_SCENES: GuideScene[] = [
  'welcome',
  'intake',
  'release',
  'profile',
  'library',
  'reserve',
  'done',
  'join',
]

/**
 * Short, witty beats — commentary tone inspired by chess narrators,
 * not anyone's real voice.
 * Release scene reads the fine print aloud so clients don't have to.
 */
export const GUIDE_SCRIPTS: Record<GuideScene, string> = {
  welcome: `Alright. Legacy K 9. I'm the little voice in the corner — unexpected, slightly smug, here for the walkthrough. Dog already on the board? Type the name, claim the household. Got a family invite code? Drop it in. First time? Hit intake. Mute me whenever. I won't be offended. Much.`,

  join: `Invite code time. Someone already claimed the pack — you're just joining the party. Paste the code, say your name, and boom: same photos, same records. Smooth.`,

  intake: `Opening move: your name and phone. Then the pet names — all of them, please, don't leave the quiet one out. Address if you've got it, care notes if the dog has opinions about leashes. When you're done, continue to the release. I'll handle the boring reading. You just fill boxes.`,

  release: `Okay, fine print. I'll read it so you don't have to squint. Checking I agree means you're cool with Legacy K 9 Handling using this. One: if you grant dog photo permission, they can photograph your pets during services and use those for promo — website, Instagram, Facebook, X, print, ads. Two: people are off by default. You and other humans stay out of marketing shots unless you explicitly opt in. Background blobs don't count as a model release. Three: social media is a separate yes — pet pics on their channels, but they won't sell your dog as stock photos to strangers. Four: no payment for this, and it's optional — you still get walks either way. Five: you're saying you're allowed to speak for every pet on this form. Six: you can email later to stop future new uses; old posts already up in good faith can stay. Seven: you swear the info you typed is basically accurate. Practical small-business consent, not a substitute for your own lawyer. Tick what you're okay with. Dog photos optional. Humans optional. Skip my voice anytime — the form still works.`,

  profile: `You're in. Profile unlocked. Photos on file, care notes, the good stuff. Need another visit? Reserve a spot. Want the album? Photo library. House-mates? Share the invite code. My work here is mostly done. Mostly.`,

  library: `Photo library. Same album the handlers see on dispatch. Pick a dog, upload from your phone, crown a best pick. Don't overthink it — unless you've got thirty thousand near-identical sit-day shots. Then overthink it.`,

  reserve: `Reservation. Pick a service, a day, a window. Note the gate code if it changed. Submit. Staff confirms on the board. Easy point.`,

  done: `And that's the game. Intake and release saved privately for Legacy K 9. When you're on the roster, claim from welcome for the fancy profile. Nice playing with you.`,
}

export function isVoiceGuideEnabled(): boolean {
  try {
    const raw = localStorage.getItem(PREF_KEY)
    if (raw === null) return true
    return raw === '1'
  } catch {
    return true
  }
}

export function setVoiceGuideEnabled(on: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, on ? '1' : '0')
  } catch {
    /* ignore */
  }
  if (!on) stopVoiceGuide()
}

export function getVoiceEngine(): VoiceEngine {
  try {
    const raw = localStorage.getItem(ENGINE_KEY)
    return raw === 'chase' ? 'chase' : 'synthetic'
  } catch {
    return 'synthetic'
  }
}

export function setVoiceEngine(engine: VoiceEngine): void {
  try {
    localStorage.setItem(ENGINE_KEY, engine)
  } catch {
    /* ignore */
  }
  stopVoiceGuide()
}

export function hasSeenScene(scene: GuideScene): boolean {
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') as Record<
      string,
      boolean
    >
    return Boolean(seen[scene])
  } catch {
    return false
  }
}

export function markSceneSeen(scene: GuideScene): void {
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') as Record<
      string,
      boolean
    >
    seen[scene] = true
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
  } catch {
    /* ignore */
  }
}

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

/** Names we refuse — celebrity / clone-adjacent branding. */
const BLOCKED_VOICE_NAME =
  /magnus|carlsen|celebrity|eleven|cloned?|descript|resemble|famous|snoop|morgan|freeman|obama|beyonc|drake|oprah|narrator pro/i

/** Prefer boring built-in synthesizers only. */
const GENERIC_VOICE_NAME =
  /google us english|microsoft (david|zira|mark|aria)|samsung english|android|speech synthesis|kal|bruce|fred|ralph|victoria|alex|samantha|daniel|moira|tessa|karen|fiona/i

/**
 * Clean synthetic voice only. Never sets a celebrity/cloned voice.
 * Falls back to browser default (utterance.lang = en-US, no voice object).
 */
export function pickSyntheticVoice(): SpeechSynthesisVoice | null {
  if (!speechSupported()) return null
  const voices = window.speechSynthesis
    .getVoices()
    .filter((v) => !BLOCKED_VOICE_NAME.test(v.name))

  const en = voices.filter((v) => /^en([-_]|$)/i.test(v.lang))
  const generic =
    en.find((v) => GENERIC_VOICE_NAME.test(v.name) && /en-US/i.test(v.lang)) ||
    en.find((v) => GENERIC_VOICE_NAME.test(v.name)) ||
    en.find((v) => /en-US/i.test(v.lang) && !/premium|enhanced|neural|wavenet|studio/i.test(v.name)) ||
    en.find((v) => /en-US/i.test(v.lang)) ||
    en[0] ||
    null

  return generic
}

export function describeDefaultVoice(): string {
  const v = pickSyntheticVoice()
  if (v) return `${v.name} (${v.lang}) — generic system TTS`
  return 'Browser default synthetic en-US (no custom voice object)'
}

// --- Chase recorded samples (IndexedDB on this device) ---------------------

function openSampleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SAMPLE_DB, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(SAMPLE_STORE)) {
        db.createObjectStore(SAMPLE_STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

export async function saveChaseSample(
  scene: GuideScene,
  blob: Blob,
): Promise<void> {
  const db = await openSampleDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SAMPLE_STORE, 'readwrite')
    tx.objectStore(SAMPLE_STORE).put(blob, scene)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Save sample failed'))
  })
  db.close()
}

export async function deleteChaseSample(scene: GuideScene): Promise<void> {
  const db = await openSampleDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SAMPLE_STORE, 'readwrite')
    tx.objectStore(SAMPLE_STORE).delete(scene)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Delete sample failed'))
  })
  db.close()
}

export async function getChaseSample(
  scene: GuideScene,
): Promise<Blob | null> {
  const db = await openSampleDb()
  const blob = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(SAMPLE_STORE, 'readonly')
    const req = tx.objectStore(SAMPLE_STORE).get(scene)
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null)
    req.onerror = () => reject(req.error ?? new Error('Read sample failed'))
  })
  db.close()
  return blob
}

export async function listChaseSampleScenes(): Promise<GuideScene[]> {
  const db = await openSampleDb()
  const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
    const tx = db.transaction(SAMPLE_STORE, 'readonly')
    const req = tx.objectStore(SAMPLE_STORE).getAllKeys()
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('List samples failed'))
  })
  db.close()
  return keys.filter((k): k is GuideScene =>
    GUIDE_SCENES.includes(k as GuideScene),
  )
}

let speakToken = 0
let activeAudio: HTMLAudioElement | null = null

export function stopVoiceGuide(): void {
  speakToken += 1
  if (speechSupported()) {
    window.speechSynthesis.cancel()
  }
  if (activeAudio) {
    activeAudio.pause()
    activeAudio.src = ''
    activeAudio = null
  }
}

function speakChunks(
  text: string,
  token: number,
  voice: SpeechSynthesisVoice | null,
): Promise<void> {
  const chunks = text
    .split(/(?<=[.!?])\s+/)
    .map((c) => c.trim())
    .filter(Boolean)

  return chunks.reduce(
    (chain, chunk) =>
      chain.then(
        () =>
          new Promise<void>((resolve) => {
            if (token !== speakToken) {
              resolve()
              return
            }
            const utter = new SpeechSynthesisUtterance(chunk)
            utter.lang = 'en-US'
            utter.rate = 1.08
            utter.pitch = 1
            utter.volume = 1
            // Only attach a vetted generic system voice; otherwise browser default
            if (voice) utter.voice = voice
            utter.onend = () => resolve()
            utter.onerror = () => resolve()
            window.speechSynthesis.speak(utter)
          }),
      ),
    Promise.resolve(),
  )
}

async function playChaseSample(
  scene: GuideScene,
  token: number,
): Promise<boolean> {
  const blob = await getChaseSample(scene)
  if (!blob || token !== speakToken) return false

  const url = URL.createObjectURL(blob)
  const audio = new Audio(url)
  activeAudio = audio

  await new Promise<void>((resolve) => {
    audio.onended = () => {
      URL.revokeObjectURL(url)
      if (activeAudio === audio) activeAudio = null
      resolve()
    }
    audio.onerror = () => {
      URL.revokeObjectURL(url)
      if (activeAudio === audio) activeAudio = null
      resolve()
    }
    void audio.play().catch(() => resolve())
  })

  return token === speakToken
}

async function speakSynthetic(
  text: string,
  token: number,
): Promise<void> {
  if (!speechSupported()) return

  const run = () => {
    if (token !== speakToken) return Promise.resolve()
    return speakChunks(text, token, pickSyntheticVoice())
  }

  if (window.speechSynthesis.getVoices().length) {
    await run()
    return
  }

  await new Promise<void>((resolve) => {
    const onVoices = () => {
      window.speechSynthesis.removeEventListener('voiceschanged', onVoices)
      void run().then(resolve)
    }
    window.speechSynthesis.addEventListener('voiceschanged', onVoices)
    window.setTimeout(() => {
      window.speechSynthesis.removeEventListener('voiceschanged', onVoices)
      void run().then(resolve)
    }, 300)
  })
}

export async function speakGuide(
  scene: GuideScene,
  opts?: { force?: boolean; text?: string },
): Promise<void> {
  if (!isVoiceGuideEnabled()) return
  if (!opts?.force && hasSeenScene(scene)) return

  const text = opts?.text ?? GUIDE_SCRIPTS[scene]
  stopVoiceGuide()
  const token = speakToken
  const engine = getVoiceEngine()

  if (engine === 'chase') {
    const played = await playChaseSample(scene, token)
    if (played) {
      if (token === speakToken) markSceneSeen(scene)
      return
    }
    // No sample for this scene yet → fall back to clean synthetic TTS
  }

  if (!speechSupported()) return
  await speakSynthetic(text, token)
  if (token === speakToken) markSceneSeen(scene)
}

export function sceneFromScreen(screen: string): GuideScene | null {
  switch (screen) {
    case 'welcome':
      return 'welcome'
    case 'intake':
      return 'intake'
    case 'release':
      return 'release'
    case 'profile':
      return 'profile'
    case 'library':
      return 'library'
    case 'reserve':
      return 'reserve'
    case 'done':
      return 'done'
    default:
      return null
  }
}
