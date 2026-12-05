import type { SupabaseClient } from '@supabase/supabase-js'
import { createId } from '../utils'

/**
 * Staff/dispatch field photos — anon-writable; separate from portal pet-photos.
 * Capture / gallery-pick stay local (IndexedDB) until Arami backup runs.
 */
export const VISIT_PHOTO_BUCKET = 'visit-photos'

const IDB_NAME = 'lk9-visit-photos'
const IDB_VERSION = 1
const IDB_STORE = 'photos'

const BACKUP_CADENCE_KEY = 'lk9-visit-photo-backup-cadence'
const BACKUP_LAST_KEY = 'lk9-visit-photo-backup-last'

/** Periodic visit-photos sync cadence (not on capture). `off` = More toggle disabled. */
export type VisitPhotoBackupCadence = 'daily' | 'weekly' | 'off'

export interface VisitPhotoBackupPrefs {
  cadence: VisitPhotoBackupCadence
  /** ISO timestamp of last successful backup attempt (any uploaded count). */
  lastBackupAt: string | null
}

export const DEFAULT_VISIT_PHOTO_BACKUP_PREFS: VisitPhotoBackupPrefs = {
  cadence: 'off',
  lastBackupAt: null,
}

export interface VisitPhotoRecord {
  id: string
  visitId: string
  householdId: string
  /** Compressed JPEG data URL — always available on this device */
  dataUrl: string
  /** Public storage URL when Arami / visit-photos backup succeeded */
  remoteUrl?: string
  createdAt: string
  by: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        const store = db.createObjectStore(IDB_STORE, { keyPath: 'id' })
        store.createIndex('visitId', 'visitId', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () =>
      reject(req.error ?? new Error('Could not open visit photo storage'))
  })
}

async function idbPut(record: VisitPhotoRecord): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    tx.objectStore(IDB_STORE).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () =>
      reject(tx.error ?? new Error('Could not save visit photo locally'))
  })
  db.close()
}

async function idbList(visitId: string): Promise<VisitPhotoRecord[]> {
  const db = await openDb()
  const rows = await new Promise<VisitPhotoRecord[]>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly')
    const idx = tx.objectStore(IDB_STORE).index('visitId')
    const req = idx.getAll(visitId)
    req.onsuccess = () => resolve((req.result as VisitPhotoRecord[]) ?? [])
    req.onerror = () =>
      reject(req.error ?? new Error('Could not load visit photos'))
  })
  db.close()
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

async function idbListAll(): Promise<VisitPhotoRecord[]> {
  const db = await openDb()
  const rows = await new Promise<VisitPhotoRecord[]>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly')
    const req = tx.objectStore(IDB_STORE).getAll()
    req.onsuccess = () => resolve((req.result as VisitPhotoRecord[]) ?? [])
    req.onerror = () =>
      reject(req.error ?? new Error('Could not list visit photos'))
  })
  db.close()
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** Downscale + JPEG compress so visit payloads / IndexedDB stay small. */
export async function compressVisitPhoto(
  file: Blob,
  maxEdge = 1280,
  quality = 0.72,
): Promise<{ blob: Blob; dataUrl: string }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Could not prepare photo for save')
  }
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(new Error('Could not compress photo')),
      'image/jpeg',
      quality,
    )
  })

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'))
    reader.readAsDataURL(blob)
  })

  return { blob, dataUrl }
}

async function tryUploadVisitPhoto(
  client: SupabaseClient,
  visitId: string,
  photoId: string,
  blob: Blob,
): Promise<string | undefined> {
  const path = `${visitId}/${photoId}.jpg`
  const { error } = await client.storage.from(VISIT_PHOTO_BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  })
  if (error) return undefined
  const { data } = client.storage.from(VISIT_PHOTO_BUCKET).getPublicUrl(path)
  return data.publicUrl
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, payload] = dataUrl.split(',', 2)
  const mime =
    /data:([^;]+)/.exec(header)?.[1] ?? 'image/jpeg'
  const binary = atob(payload ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

/**
 * Save a field photo for a visit — local IndexedDB only.
 * Does not upload to Arami / visit-photos (or portal pet-photos) on capture or gallery pick.
 * Cloud sync happens only via {@link backupVisitPhotos} on the configured cadence.
 */
export async function saveVisitPhoto(
  _client: SupabaseClient,
  opts: {
    visitId: string
    householdId: string
    file: File | Blob
    by: string
  },
): Promise<VisitPhotoRecord> {
  const { dataUrl } = await compressVisitPhoto(opts.file)
  const id = createId('vphoto')
  const record: VisitPhotoRecord = {
    id,
    visitId: opts.visitId,
    householdId: opts.householdId,
    dataUrl,
    createdAt: new Date().toISOString(),
    by: opts.by,
  }
  await idbPut(record)
  return record
}

export async function listVisitPhotos(
  visitId: string,
): Promise<VisitPhotoRecord[]> {
  try {
    return await idbList(visitId)
  } catch {
    return []
  }
}

export async function listPendingBackupPhotos(): Promise<VisitPhotoRecord[]> {
  try {
    const all = await idbListAll()
    return all.filter((p) => !p.remoteUrl)
  } catch {
    return []
  }
}

export function loadVisitPhotoBackupPrefs(): VisitPhotoBackupPrefs {
  let cadence: VisitPhotoBackupCadence =
    DEFAULT_VISIT_PHOTO_BACKUP_PREFS.cadence
  try {
    const raw = localStorage.getItem(BACKUP_CADENCE_KEY)
    if (raw === 'daily' || raw === 'weekly' || raw === 'off') cadence = raw
  } catch {
    /* ignore */
  }
  let lastBackupAt: string | null = null
  try {
    const raw = localStorage.getItem(BACKUP_LAST_KEY)
    if (raw && !Number.isNaN(Date.parse(raw))) lastBackupAt = raw
  } catch {
    /* ignore */
  }
  return { cadence, lastBackupAt }
}

export function saveVisitPhotoBackupCadence(
  cadence: VisitPhotoBackupCadence,
): VisitPhotoBackupCadence {
  try {
    localStorage.setItem(BACKUP_CADENCE_KEY, cadence)
  } catch {
    /* ignore */
  }
  return cadence
}

function markBackupRan(at = new Date().toISOString()) {
  try {
    localStorage.setItem(BACKUP_LAST_KEY, at)
  } catch {
    /* ignore */
  }
  return at
}

function backupIsDue(prefs: VisitPhotoBackupPrefs, now = Date.now()): boolean {
  if (prefs.cadence === 'off') return false
  if (!prefs.lastBackupAt) return true
  const last = Date.parse(prefs.lastBackupAt)
  if (Number.isNaN(last)) return true
  const dayMs = 24 * 60 * 60 * 1000
  const windowMs = prefs.cadence === 'weekly' ? 7 * dayMs : dayMs
  return now - last >= windowMs
}

export interface VisitPhotoBackupResult {
  attempted: number
  uploaded: number
  skipped: number
  failed: number
  due: boolean
  ran: boolean
  lastBackupAt: string | null
}

/**
 * Arami directory sync: upload local-only visit photos to `visit-photos`.
 * Never uses portal `pet-photos` / register_pet_photo.
 */
export async function backupVisitPhotos(
  client: SupabaseClient,
  opts?: { force?: boolean },
): Promise<VisitPhotoBackupResult> {
  const prefs = loadVisitPhotoBackupPrefs()
  const due = opts?.force || backupIsDue(prefs)
  if (!due) {
    return {
      attempted: 0,
      uploaded: 0,
      skipped: 0,
      failed: 0,
      due: false,
      ran: false,
      lastBackupAt: prefs.lastBackupAt,
    }
  }

  const pending = await listPendingBackupPhotos()
  let uploaded = 0
  let failed = 0
  for (const photo of pending) {
    try {
      const blob = dataUrlToBlob(photo.dataUrl)
      const remoteUrl = await tryUploadVisitPhoto(
        client,
        photo.visitId,
        photo.id,
        blob,
      )
      if (!remoteUrl) {
        failed += 1
        continue
      }
      await idbPut({ ...photo, remoteUrl })
      uploaded += 1
    } catch {
      failed += 1
    }
  }

  const lastBackupAt = markBackupRan()
  return {
    attempted: pending.length,
    uploaded,
    skipped: 0,
    failed,
    due: true,
    ran: true,
    lastBackupAt,
  }
}

/** Run backup only when the daily/weekly window has elapsed. */
export async function maybeRunVisitPhotoBackup(
  client: SupabaseClient,
): Promise<VisitPhotoBackupResult> {
  return backupVisitPhotos(client, { force: false })
}

export function displayUrl(photo: VisitPhotoRecord): string {
  return photo.remoteUrl || photo.dataUrl
}

export function isSecurePhotoContext(): boolean {
  if (typeof window === 'undefined') return false
  if (window.isSecureContext) return true
  // localhost is fine for Vite
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1'
}

export function photoPermissionHint(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  const lower = msg.toLowerCase()
  if (
    lower.includes('not allowed') ||
    lower.includes('notallowed') ||
    lower.includes('permission') ||
    lower.includes('accessdenied') ||
    lower.includes('denied')
  ) {
    return (
      'Photo save was blocked for this session. Stay on the Legacy K9 HTTPS app ' +
      '(exported day in the app — not a downloaded file), then try Take photo again.'
    )
  }
  if (lower.includes('sign-in required')) {
    return (
      'Portal photo library needs a client sign-in. Field photos save on this device ' +
      'until Arami backup runs — try Take photo or Choose from gallery again.'
    )
  }
  return msg || 'Could not save photo'
}

export function formatBackupCadenceLabel(
  cadence: VisitPhotoBackupCadence,
): string {
  if (cadence === 'off') return 'Off'
  return cadence === 'weekly' ? 'Weekly' : 'Daily'
}
