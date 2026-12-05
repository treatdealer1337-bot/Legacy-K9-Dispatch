import type { SupabaseClient } from '@supabase/supabase-js'
import {
  computeDHash,
  probeImageSize,
  sha256Hex,
} from './photoHash'

export const PET_PHOTO_BUCKET = 'pet-photos'
/** Hamming distance ≤ this → flagged as near-duplicate for review */
export const DUP_THRESHOLD = 8

export interface PetPhoto {
  id: string
  household_id: string
  pet_id: string
  pet_name: string
  storage_path: string | null
  public_url: string
  content_sha256: string | null
  phash: string | null
  width: number | null
  height: number | null
  bytes: number | null
  is_best_pick: boolean
  status: 'active' | 'queued_cull' | 'archived'
  source: 'staff' | 'client' | 'seed'
  uploaded_by: string | null
  note: string | null
  created_at: string
  updated_at: string
}

export interface PetPhotoCount {
  petId: string
  count: number
  bestPickId: string | null
}

export interface DupGroupMember {
  photoId: string
  distance: number
}

export interface PetPhotoDupGroup {
  id: string
  householdId: string
  petId: string
  status: 'open' | 'resolved'
  memberCount: number
  maxDistance: number
  representativePhotoId: string | null
  photoIds: string[]
  members: DupGroupMember[]
}

export interface PetPhotoLibrary {
  ok: boolean
  householdId: string
  photos: PetPhoto[]
  counts: PetPhotoCount[]
  dupGroups: PetPhotoDupGroup[]
}

function extForMime(mime: string): string {
  if (mime.includes('png')) return 'png'
  if (mime.includes('webp')) return 'webp'
  if (mime.includes('gif')) return 'gif'
  return 'jpg'
}

export async function fetchPetPhotoLibrary(
  client: SupabaseClient,
  householdId: string | null,
  petId?: string | null,
): Promise<PetPhotoLibrary> {
  const { data, error } = await client.rpc('get_pet_photo_library', {
    p_household_id: householdId,
    p_pet_id: petId ?? null,
  })
  if (error) throw error
  return data as PetPhotoLibrary
}

export async function uploadPetPhoto(
  client: SupabaseClient,
  opts: {
    householdId: string
    petId: string
    petName: string
    file: File
    source: 'staff' | 'client'
    isBestPick?: boolean
    note?: string
  },
): Promise<PetPhoto> {
  const [phash, contentSha256, size] = await Promise.all([
    computeDHash(opts.file),
    sha256Hex(opts.file),
    probeImageSize(opts.file),
  ])

  const ext = extForMime(opts.file.type || 'image/jpeg')
  const storagePath = `${opts.householdId}/${opts.petId}/${crypto.randomUUID()}.${ext}`

  const { error: upError } = await client.storage
    .from(PET_PHOTO_BUCKET)
    .upload(storagePath, opts.file, {
      contentType: opts.file.type || 'image/jpeg',
      upsert: false,
    })
  if (upError) throw upError

  const { data: pub } = client.storage
    .from(PET_PHOTO_BUCKET)
    .getPublicUrl(storagePath)

  const { data, error } = await client.rpc('register_pet_photo', {
    meta: {
      householdId: opts.householdId,
      petId: opts.petId,
      petName: opts.petName,
      storagePath,
      publicUrl: pub.publicUrl,
      contentSha256,
      phash,
      width: size.width,
      height: size.height,
      bytes: opts.file.size,
      source: opts.source,
      isBestPick: opts.isBestPick ?? false,
      note: opts.note ?? null,
      dupThreshold: DUP_THRESHOLD,
    },
  })
  if (error) throw error
  const result = data as { ok?: boolean; photo?: PetPhoto }
  if (!result?.photo) throw new Error('Photo registration failed')
  return result.photo
}

export async function setBestPick(
  client: SupabaseClient,
  photoId: string,
): Promise<void> {
  const { error } = await client.rpc('set_pet_photo_best_pick', {
    p_photo_id: photoId,
  })
  if (error) throw error
}

export async function resolveDupGroup(
  client: SupabaseClient,
  groupId: string,
  keepPhotoId: string,
  queueCullIds: string[],
): Promise<void> {
  const { error } = await client.rpc('mark_pet_photo_dup_review', {
    p_group_id: groupId,
    p_keep_photo_id: keepPhotoId,
    p_queue_cull_ids: queueCullIds,
  })
  if (error) throw error
}

export async function rebuildDupGroups(
  client: SupabaseClient,
  householdId: string,
  petId: string,
): Promise<void> {
  const { error } = await client.rpc('rebuild_pet_photo_dup_groups', {
    p_household_id: householdId,
    p_pet_id: petId,
    p_threshold: DUP_THRESHOLD,
  })
  if (error) throw error
}

export function countForPet(
  library: PetPhotoLibrary | null,
  petId: string,
): number {
  return library?.counts.find((c) => c.petId === petId)?.count ?? 0
}

export function bestPickForPet(
  library: PetPhotoLibrary | null,
  petId: string,
): PetPhoto | null {
  if (!library) return null
  const bestId = library.counts.find((c) => c.petId === petId)?.bestPickId
  if (bestId) {
    const hit = library.photos.find((p) => p.id === bestId)
    if (hit) return hit
  }
  return (
    library.photos.find((p) => p.pet_id === petId && p.is_best_pick) ??
    library.photos.find((p) => p.pet_id === petId) ??
    null
  )
}

export function openDupGroupsForPet(
  library: PetPhotoLibrary | null,
  petId: string,
): PetPhotoDupGroup[] {
  return (library?.dupGroups ?? []).filter(
    (g) => g.petId === petId && g.status === 'open' && g.memberCount >= 2,
  )
}
