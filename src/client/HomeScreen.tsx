import { useEffect, useState, type FormEvent } from 'react'
import { clearDraft, loadDraft, saveDraft } from './drafts'
import type { PortalHome, PortalPet } from './portalApi'
import { ProfilePhotoAlbum } from './ProfilePhotoAlbum'
import {
  SERVICES_SELECTABLE,
  SITTING_FREQUENCY,
  CAT_SITTING_SERVICE,
  DOG_SITTING_SERVICE,
  WALK_SERVICE,
} from './services'
import {
  PET_SPECIES_LABEL,
  PET_SPECIES_ORDER,
  breedFieldLabel,
  breedFieldPlaceholder,
  emptyPetsLead,
  normalizeSpecies,
  petSectionTitle,
  speciesLabel,
  type PetSpecies,
} from './species'
import { HelpTroubleControl } from './HelpTroubleControl'
import { clientSupabase } from './supabase'

interface HomeScreenProps {
  home: PortalHome
  email: string | null
  onRefresh: () => Promise<void>
  onSignOut: () => void
  onNeedWaiver: () => void
  onEditProfile: () => void
  onWalkIntake: () => void
  onSittingIntake: () => void
}

function formatLocalDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function HomeScreen({
  home,
  email,
  onRefresh,
  onSignOut,
  onNeedWaiver,
  onEditProfile,
  onWalkIntake,
  onSittingIntake,
}: HomeScreenProps) {
  const draft = loadDraft<{
    petName: string
    species: PetSpecies
    breed: string
    notes: string
    photoUrl: string
  }>('home-v1')

  const [petName, setPetName] = useState(draft?.petName ?? '')
  const [species, setSpecies] = useState<PetSpecies>(
    draft?.species ? normalizeSpecies(draft.species) : 'dog',
  )
  const [breed, setBreed] = useState(draft?.breed ?? '')
  const [notes, setNotes] = useState(draft?.notes ?? '')
  const [photoUrl, setPhotoUrl] = useState(draft?.photoUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [showPetForm, setShowPetForm] = useState(home.pets.length === 0)

  useEffect(() => {
    saveDraft('home-v1', { petName, species, breed, notes, photoUrl })
  }, [petName, species, breed, notes, photoUrl])

  async function addPet(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      const { error: rpcErr } = await clientSupabase.rpc('upsert_portal_pet', {
        pet: {
          name: petName.trim(),
          species,
          breed: breed.trim() || null,
          medicalNotes: notes.trim() || null,
          photoUrl: photoUrl.trim() || null,
        },
      })
      if (rpcErr) throw rpcErr
      clearDraft('home-v1')
      setPetName('')
      setSpecies('dog')
      setBreed('')
      setNotes('')
      setPhotoUrl('')
      setShowPetForm(false)
      setFlash('Pet saved.')
      await onRefresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save pet')
    } finally {
      setBusy(false)
    }
  }

  const firstName = home.client?.full_name?.split(/\s+/)[0] || 'there'
  const walkDone = Boolean(home.walkIntake?.completed_at)
  const sitFreq = home.sittingIntake?.visits_per_day
  const sitDays = home.sittingDays ?? []
  const petsTitle = petSectionTitle(home.pets)

  return (
    <section className="portal-screen">
      <header className="portal-hero compact home-hero">
        <div className="home-hero-main">
          <ProfilePhotoAlbum pets={home.pets} size="hero" />
          <div className="home-hero-copy">
            <p className="brand-mark">Legacy K9 Handling</p>
            <h1>Hi, {firstName}</h1>
            <p>
              {email ?? home.client?.email ?? 'Signed in'}
              {home.waiverSigned
                ? ' · agreement signed'
                : ' · agreement needed to book'}
            </p>
          </div>
        </div>
        <button type="button" className="btn-ghost tiny" onClick={onSignOut}>
          Sign out
        </button>
      </header>

      {flash ? <p className="flash">{flash}</p> : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      {!home.waiverSigned ? (
        <div className="portal-card gate-card">
          <h2>Care agreement</h2>
          <p className="card-lead">
            Sign the current agreement before requesting visits.
          </p>
          <div className="actions">
            <button type="button" className="btn-primary" onClick={onNeedWaiver}>
              Review & sign
            </button>
          </div>
        </div>
      ) : null}

      <div className="portal-card">
        <div className="card-head">
          <h2>{petsTitle}</h2>
          <button
            type="button"
            className="btn-ghost tiny"
            onClick={() => setShowPetForm((v) => !v)}
          >
            {showPetForm ? 'Hide' : 'Add'}
          </button>
        </div>
        {home.pets.length === 0 && !showPetForm ? (
          <p className="card-lead">{emptyPetsLead(0)}</p>
        ) : null}
        <ul className="pet-list">
          {home.pets.map((pet: PortalPet) => (
            <li key={pet.id}>
              {pet.photo_url ? (
                <img
                  className="pet-avatar photo"
                  src={pet.photo_url}
                  alt=""
                />
              ) : (
                <span className="pet-avatar" aria-hidden>
                  {pet.name.slice(0, 1)}
                </span>
              )}
              <div>
                <strong>{pet.name}</strong>
                <span>
                  {[pet.breed, speciesLabel(pet.species)]
                    .filter(Boolean)
                    .join(' · ') || speciesLabel(pet.species)}
                </span>
              </div>
            </li>
          ))}
        </ul>
        {showPetForm ? (
          <form onSubmit={(e) => void addPet(e)} className="nested-form">
            <label className="field">
              <span>Name</span>
              <input
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                required
              />
            </label>
            <fieldset className="species-picks">
              <legend>Species</legend>
              <div
                className="species-row"
                role="radiogroup"
                aria-label="Pet species"
              >
                {PET_SPECIES_ORDER.map((id) => {
                  const on = species === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={`species-chip${on ? ' on' : ''}`}
                      onClick={() => setSpecies(id)}
                    >
                      {PET_SPECIES_LABEL[id]}
                    </button>
                  )
                })}
              </div>
              {species === 'other' ? (
                <p className="species-hint">
                  Birds, rabbits, and other non-dog, non-cat pets — describe the
                  type below.
                </p>
              ) : null}
            </fieldset>
            <label className="field">
              <span>{breedFieldLabel(species)}</span>
              <input
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                placeholder={breedFieldPlaceholder(species)}
              />
            </label>
            <label className="field">
              <span>Profile photo URL (optional)</span>
              <input
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://… or /pets/your-pet.jpg"
                inputMode="url"
              />
            </label>
            <label className="field">
              <span>Notes (optional)</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Anything the handler should know at a glance"
              />
            </label>
            <div className="actions">
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save pet'}
              </button>
            </div>
          </form>
        ) : null}
      </div>

      <div className="portal-card">
        <h2>Services</h2>
        <p className="card-lead">
          Walks for dogs, plus dog sitting and cat sitting. Booking is not open
          yet — you can review each one and fill the matching intake. Other
          pets use the sitting intake too.
        </p>
        {!SERVICES_SELECTABLE ? (
          <p className="select-lock">Not selectable yet</p>
        ) : null}

        <article className="service-card walk-card">
          <p className="service-kicker">Walks</p>
          <h3>{WALK_SERVICE.title}</h3>
          <p>{WALK_SERVICE.summary}</p>
          <p className="service-meta">{WALK_SERVICE.duration}</p>
          <button
            type="button"
            className="btn-primary"
            onClick={onWalkIntake}
          >
            {walkDone ? 'Update walk intake' : 'Walk intake'}
          </button>
        </article>

        <article className="service-card sit-card">
          <p className="service-kicker sit">{DOG_SITTING_SERVICE.kicker}</p>
          <h3>{DOG_SITTING_SERVICE.title}</h3>
          <p>{DOG_SITTING_SERVICE.summary}</p>
          <p className="service-meta">{DOG_SITTING_SERVICE.duration}</p>
          <ul className="freq-preview">
            {([2, 3, 4] as const).map((n) => (
              <li key={n}>
                <strong>{SITTING_FREQUENCY[n].label}</strong>
                <span>{SITTING_FREQUENCY[n].cadence}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn-sit" onClick={onSittingIntake}>
            {sitFreq
              ? `Sitting intake · ${SITTING_FREQUENCY[sitFreq].label}`
              : 'Pet-sitting intake'}
          </button>
        </article>

        <article className="service-card sit-card cat-sit-card">
          <p className="service-kicker sit">{CAT_SITTING_SERVICE.kicker}</p>
          <h3>{CAT_SITTING_SERVICE.title}</h3>
          <p>{CAT_SITTING_SERVICE.summary}</p>
          <p className="service-meta">{CAT_SITTING_SERVICE.duration}</p>
          <ul className="freq-preview">
            {([2, 3, 4] as const).map((n) => (
              <li key={n}>
                <strong>{SITTING_FREQUENCY[n].label}</strong>
                <span>{SITTING_FREQUENCY[n].cadence}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn-sit" onClick={onSittingIntake}>
            {sitFreq
              ? `Sitting intake · ${SITTING_FREQUENCY[sitFreq].label}`
              : 'Pet-sitting intake'}
          </button>
        </article>
      </div>

      {sitDays.length > 0 ? (
        <div className="portal-card sit-card">
          <h2>Sitting day tracker</h2>
          <p className="card-lead">
            Each day of a sit is tracked on its own. Visits planned vs
            completed will show here as care happens.
          </p>
          <ul className="day-tracker">
            {sitDays.map((day) => (
              <li key={day.id}>
                <strong>{formatLocalDate(day.service_date)}</strong>
                <span>
                  {day.visits_completed}/{day.visits_planned} visits ·{' '}
                  {day.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="portal-actions-row">
        <a className="btn-ghost solid pricing-link" href="/pricing.html">
          Services & pricing
        </a>
        <button type="button" className="btn-ghost solid" onClick={onEditProfile}>
          Edit profile
        </button>
      </div>

      <HelpTroubleControl
        placement="home"
        signedIn
        contactEmail={email ?? ''}
        reporterName={home.client?.full_name ?? ''}
      />
    </section>
  )
}
