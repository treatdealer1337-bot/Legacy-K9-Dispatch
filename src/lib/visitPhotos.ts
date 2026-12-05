import type { SupabaseClient } from '@supabase/supabase-js'
import { createId } from '../utils'

/** Staff/dispatch field photos — anon-writable; separate from portal pet-photos. */
export const VISIT_PHOTO_BUCKET = 'visit-photos'

const IDB_NAME = 'lk9-visit-photos'
const IDB_VERSION = 1
const IDB_STORE = 'photos'

export interface VisitPhotoRecord {
  id: string
  visitId: string
  householdId: string
  /** Compressed JPEG data URL — always available on this device */
  dataUrl: string
  /** Public storage URL when cloud upload succeeded */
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

/**
 * Save a field photo for a visit.
 * Always persists locally (gallery works offline / without portal sign-in).
 * Uploads to `visit-photos` when the anon board key is allowed; otherwise keeps data URL.
 */
export async function saveVisitPhoto(
  client: SupabaseClient,
  opts: {
    visitId: string
    householdId: string
    file: File | Blob
    by: string
  },
): Promise<VisitPhotoRecord> {
  const { blob, dataUrl } = await compressVisitPhoto(opts.file)
  const id = createId('vphoto')
  const remoteUrl = await tryUploadVisitPhoto(
    client,
    opts.visitId,
    id,
    blob,
  )
  const record: VisitPhotoRecord = {
    id,
    visitId: opts.visitId,
    householdId: opts.householdId,
    dataUrl,
    remoteUrl,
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
      'Portal photo library needs a client sign-in. Field photos now save on the ' +
      'dispatch schedule instead — try Take photo again.'
    )
  }
  return msg || 'Could not save photo'
}
