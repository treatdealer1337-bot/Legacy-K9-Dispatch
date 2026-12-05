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
import type { PortalHousehold } from './portalTypes'
import { clientSupabase } from './supabase'

interface ClientPhotoLibraryProps {
  household: PortalHousehold
  onBack: () => void
}

export function ClientPhotoLibrary({
  household,
  onBack,
}: ClientPhotoLibraryProps) {
  const [library, setLibrary] = useState<PetPhotoLibrary | null>(null)
  const [petId, setPetId] = useState(household.pets[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const pets = household.pets
  const activePet = pets.find((p) => p.id === petId) ?? pets[0]

  const refresh = useCallback(async () => {
    const data = await fetchPetPhotoLibrary(clientSupabase, null, null)
    setLibrary(data)
  }, [])

  useEffect(() => {
    setBusy(true)
    void refresh()
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Could not load photos'),
      )
      .finally(() => setBusy(false))
  }, [refresh])

  const photos = useMemo(
    () =>
      (library?.photos ?? []).filter(
        (p: PetPhoto) =>
          (!activePet?.id || p.pet_id === activePet.id) &&
          p.status === 'active',
      ),
    [library, activePet?.id],
  )

  const count = activePet?.id ? countForPet(library, activePet.id) : photos.length
  const best = activePet?.id ? bestPickForPet(library, activePet.id) : null

  async function onUpload(files: FileList | null) {
    if (!files?.length || !activePet?.id) return
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      for (const file of [...files]) {
        if (!file.type.startsWith('image/')) continue
        await uploadPetPhoto(clientSupabase, {
          householdId: household.householdId,
          petId: activePet.id,
          petName: activePet.name,
          file,
          source: 'client',
          isBestPick: count === 0,
        })
      }
      await refresh()
      setFlash('Photos added to your shared Legacy K9 library.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  async function onBest(photo: PetPhoto) {
    setBusy(true)
    setError(null)
    try {
      await setBestPick(clientSupabase, photo.id)
      await refresh()
      setFlash(`Best pick updated for ${photo.pet_name}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update best pick')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="client-card soft-card library-card">
      <button type="button" className="btn-ghost back-link" onClick={onBack}>
        ← Back to profile
      </button>
      <h2>Pet photo library</h2>
      <p className="card-lead">
        The same album Chase & Christina keep on the dispatch board. Count,
        best pick, and new uploads stay in sync.
      </p>

      <div className="library-pet-tabs">
        {pets.map((pet) => {
          const id = pet.id ?? pet.name
          const n = pet.id ? countForPet(library, pet.id) : 0
          const thumb =
            (pet.id ? bestPickForPet(library, pet.id) : null)?.public_url ??
            pet.photoUrl
          return (
            <button
              key={id}
              type="button"
              className={`library-pet-tab${id === (activePet?.id ?? activePet?.name) ? ' active' : ''}`}
              onClick={() => setPetId(pet.id ?? '')}
            >
              {thumb ? <img src={thumb} alt="" /> : <span>{pet.name.slice(0, 1)}</span>}
              <strong>{pet.name}</strong>
              <em>{n}</em>
            </button>
          )
        })}
      </div>

      <div className="library-stats">
        <div>
          <strong>{count}</strong>
          <span>on file</span>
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
        <label className="btn-primary" style={{ flex: 1, textAlign: 'center' }}>
          {busy ? 'Working…' : 'Add photos'}
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            disabled={busy || !activePet?.id}
            onChange={(e) => {
              void onUpload(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
      </div>

      {!activePet?.id ? (
        <p className="card-lead">
          This dog isn’t linked with a roster pet id yet — ask Legacy K9 staff
          to open the household photo library after claiming.
        </p>
      ) : null}

      <div className="library-grid">
        {photos.map((photo: PetPhoto) => (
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

      {busy && photos.length === 0 ? (
        <p className="muted-center">Loading photos…</p>
      ) : null}
      {!busy && photos.length === 0 && activePet?.id ? (
        <p className="muted-center">
          No library photos yet for {activePet.name}. Add some from a visit, or
          staff can upload from Directory.
        </p>
      ) : null}
    </section>
  )
}
