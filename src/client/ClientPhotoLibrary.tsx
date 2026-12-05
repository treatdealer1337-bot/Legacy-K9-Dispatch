import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  bestPickForPet,
  countForPet,
  fetchPetPhotoLibrary,
  setBestPick,
  uploadPetPhoto,
  type PetPhoto,
  type PetPhotoLibrary,
} from '../lib/petPhotos'
import type { PortalPet } from './portalApi'
import { clientSupabase } from './supabase'

interface ClientPhotoLibraryProps {
  pets: PortalPet[]
  onBack: () => void
  onPetsChanged?: () => Promise<void>
}

/** Compress a picked image to a data URL for portal pet profile photos. */
async function fileToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const maxEdge = 1280
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare photo')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}

/**
 * Care photo surface for the client portal.
 * Prefers the shared pet-photos library when staff have linked a household;
 * otherwise uploads update the portal pet profile photo (real file pick, not
 * the training Resource Library).
 */
export function ClientPhotoLibrary({
  pets,
  onBack,
  onPetsChanged,
}: ClientPhotoLibraryProps) {
  const [library, setLibrary] = useState<PetPhotoLibrary | null>(null)
  const [sharedAvailable, setSharedAvailable] = useState(false)
  const [petId, setPetId] = useState(pets[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const activePet = pets.find((p) => p.id === petId) ?? pets[0]

  const refreshShared = useCallback(async () => {
    try {
      const data = await fetchPetPhotoLibrary(clientSupabase, null, null)
      if (data?.ok && data.householdId) {
        setLibrary(data)
        setSharedAvailable(true)
        return
      }
      setLibrary(null)
      setSharedAvailable(false)
    } catch {
      setLibrary(null)
      setSharedAvailable(false)
    }
  }, [])

  useEffect(() => {
    setBusy(true)
    void refreshShared().finally(() => setBusy(false))
  }, [refreshShared])

  useEffect(() => {
    if (!pets.some((p) => p.id === petId) && pets[0]?.id) {
      setPetId(pets[0].id)
    }
  }, [pets, petId])

  const sharedPhotos = useMemo(
    () =>
      (library?.photos ?? []).filter(
        (p: PetPhoto) =>
          (!activePet?.id || p.pet_id === activePet.id) &&
          p.status === 'active',
      ),
    [library, activePet?.id],
  )

  const count = sharedAvailable && activePet?.id
    ? countForPet(library, activePet.id)
    : activePet?.photo_url
      ? 1
      : 0
  const best =
    sharedAvailable && activePet?.id
      ? bestPickForPet(library, activePet.id)
      : null

  async function onUploadShared(files: FileList | null) {
    if (!files?.length || !activePet?.id || !library?.householdId) return
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      for (const file of [...files]) {
        if (!file.type.startsWith('image/')) continue
        await uploadPetPhoto(clientSupabase, {
          householdId: library.householdId,
          petId: activePet.id,
          petName: activePet.name,
          file,
          source: 'client',
          isBestPick: count === 0,
        })
      }
      await refreshShared()
      setFlash('Photos added to your shared Legacy K9 care album.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  async function onUploadPortalProfile(files: FileList | null) {
    if (!files?.length || !activePet?.id) return
    const file = [...files].find((f) => f.type.startsWith('image/'))
    if (!file) return
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      const dataUrl = await fileToDataUrl(file)
      const { error: rpcErr } = await clientSupabase.rpc('upsert_portal_pet', {
        pet: {
          id: activePet.id,
          name: activePet.name,
          species: activePet.species,
          breed: activePet.breed,
          medicalNotes: activePet.medical_notes,
          photoUrl: dataUrl,
        },
      })
      if (rpcErr) throw rpcErr
      setFlash(`Photo saved for ${activePet.name}.`)
      await onPetsChanged?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save photo')
    } finally {
      setBusy(false)
    }
  }

  async function onBest(photo: PetPhoto) {
    setBusy(true)
    setError(null)
    try {
      await setBestPick(clientSupabase, photo.id)
      await refreshShared()
      setFlash(`Best pick updated for ${photo.pet_name}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update best pick')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="portal-screen" aria-label="Care photos">
      <header className="portal-hero compact">
        <p className="brand-mark">Legacy K9 Handling</p>
        <h1>Care photos</h1>
        <p>
          {sharedAvailable
            ? 'The same album Chase & Christina keep for your pets.'
            : 'Add or update photos of your pets. Handler visit shots will show here when shared.'}
        </p>
      </header>

      <div className="portal-card">
        {pets.length === 0 ? (
          <p className="card-lead">
            Add a pet on Home first, then come back to upload photos.
          </p>
        ) : (
          <>
            <div className="library-pet-tabs">
              {pets.map((pet) => {
                const n = sharedAvailable
                  ? countForPet(library, pet.id)
                  : pet.photo_url
                    ? 1
                    : 0
                const thumb = sharedAvailable
                  ? (bestPickForPet(library, pet.id)?.public_url ??
                    pet.photo_url)
                  : pet.photo_url
                return (
                  <button
                    key={pet.id}
                    type="button"
                    className={`library-pet-tab${pet.id === activePet?.id ? ' active' : ''}`}
                    onClick={() => setPetId(pet.id)}
                  >
                    {thumb ? (
                      <img src={thumb} alt="" />
                    ) : (
                      <span>{pet.name.slice(0, 1)}</span>
                    )}
                    <strong>{pet.name}</strong>
                    <em>{n}</em>
                  </button>
                )
              })}
            </div>

            <div className="library-stats">
              <div>
                <strong>{count}</strong>
                <span>{sharedAvailable ? 'on file' : 'profile'}</span>
              </div>
              <div>
                <strong>{best ? '★' : '—'}</strong>
                <span>best pick</span>
              </div>
            </div>

            {flash ? <p className="flash">{flash}</p> : null}
            {error ? (
              <p className="error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="actions">
              <label className="btn-primary photo-upload-btn">
                {busy ? 'Working…' : 'Add photos'}
                <input
                  type="file"
                  accept="image/*"
                  multiple={sharedAvailable}
                  capture="environment"
                  hidden
                  disabled={busy || !activePet?.id}
                  onChange={(e) => {
                    if (sharedAvailable) {
                      void onUploadShared(e.target.files)
                    } else {
                      void onUploadPortalProfile(e.target.files)
                    }
                    e.target.value = ''
                  }}
                />
              </label>
            </div>

            {sharedAvailable ? (
              <div className="library-grid">
                {sharedPhotos.map((photo: PetPhoto) => (
                  <figure
                    key={photo.id}
                    className={`library-tile${photo.is_best_pick ? ' best' : ''}`}
                  >
                    <img src={photo.public_url} alt={photo.pet_name} />
                    <figcaption>
                      {photo.is_best_pick ? (
                        <span className="best-pill">Best pick</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onBest(photo)}
                        >
                          Make best pick
                        </button>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : activePet?.photo_url ? (
              <div className="library-grid">
                <figure className="library-tile">
                  <img src={activePet.photo_url} alt={activePet.name} />
                  <figcaption>
                    <span className="best-pill">Profile</span>
                  </figcaption>
                </figure>
              </div>
            ) : null}

            {busy && sharedPhotos.length === 0 && !activePet?.photo_url ? (
              <p className="muted-center">Loading photos…</p>
            ) : null}
            {!busy &&
            sharedAvailable &&
            sharedPhotos.length === 0 &&
            activePet?.id ? (
              <p className="muted-center">
                No care photos yet for {activePet.name}. Add some here, or
                handlers can upload from a visit.
              </p>
            ) : null}
            {!busy &&
            !sharedAvailable &&
            !activePet?.photo_url &&
            activePet?.id ? (
              <p className="muted-center">
                No photo yet for {activePet.name}. Use Add photos to pick from
                your camera or gallery.
              </p>
            ) : null}
          </>
        )}
      </div>

      <p className="card-lead muted-center care-photo-footnote">
        This is your care photo album — not the training resource list.
      </p>

      <div className="actions">
        <button type="button" className="btn-ghost solid" onClick={onBack}>
          Back to home
        </button>
      </div>
    </section>
  )
}
