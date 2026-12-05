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
  sittingVisitLabels,
} from './services'
import {
  COMMON_PET_OPTIONS,
  WRITE_YOUR_OWN_VALUE,
  breedFieldLabel,
  breedFieldPlaceholder,
  emptyPetsLead,
  normalizeSpecies,
  petSectionTitle,
  pickerValueFromSpecies,
  speciesFromPicker,
  speciesLabel,
  type PetPickerValue,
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
  onOpenLibrary: () => void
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
  onOpenLibrary,
  onWalkIntake,
  onSittingIntake,
}: HomeScreenProps) {
  const draft = loadDraft<{
    petName: string
    species: string
    petKind?: PetPickerValue
    customKind?: string
    breed: string
    notes: string
    photoUrl: string
  }>('home-v1')

  const initialSpecies = draft?.species
    ? normalizeSpecies(draft.species)
    : 'dog'
  const [petName, setPetName] = useState(draft?.petName ?? '')
  const [petKind, setPetKind] = useState<PetPickerValue>(
    draft?.petKind ?? pickerValueFromSpecies(initialSpecies),
  )
  const [customKind, setCustomKind] = useState(
    draft?.customKind ??
      (pickerValueFromSpecies(initialSpecies) === WRITE_YOUR_OWN_VALUE
        ? initialSpecies
        : ''),
  )
  const [breed, setBreed] = useState(draft?.breed ?? '')
  const [notes, setNotes] = useState(draft?.notes ?? '')
  const [photoUrl, setPhotoUrl] = useState(draft?.photoUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [showPetForm, setShowPetForm] = useState(home.pets.length === 0)

  const species = speciesFromPicker(petKind, customKind)

  useEffect(() => {
    saveDraft('home-v1', {
      petName,
      species,
      petKind,
      customKind,
      breed,
      notes,
      photoUrl,
    })
  }, [petName, species, petKind, customKind, breed, notes, photoUrl])

  async function addPet(e: FormEvent) {
    e.preventDefault()
    if (petKind === WRITE_YOUR_OWN_VALUE && !customKind.trim()) {
      setError('Write in what kind of pet, or pick one from the list.')
      return
    }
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
      setPetKind('dog')
      setCustomKind('')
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
            <label className="field">
              <span>What kind of pet?</span>
              <select
                className="pet-kind-select"
                value={petKind}
                aria-label="What kind of pet"
                onChange={(e) => {
                  const next = e.target.value as PetPickerValue
                  setPetKind(next)
                  if (next !== WRITE_YOUR_OWN_VALUE) setCustomKind('')
                }}
              >
                {COMMON_PET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                <option value={WRITE_YOUR_OWN_VALUE}>Write your own…</option>
              </select>
            </label>
            {petKind === WRITE_YOUR_OWN_VALUE ? (
              <label className="field">
                <span>Write your own</span>
                <input
                  value={customKind}
                  onChange={(e) => setCustomKind(e.target.value)}
                  placeholder="e.g. parrot, sugar glider, goat…"
                  required
                />
              </label>
            ) : null}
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
          yet — you can review each one and fill the matching intake. Dogs,
          cats, and other pets use the sitting path too.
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
        <div className="portal-card sit-card sit-day-simple">
          <h2>Your sit days</h2>
          <p className="card-lead">
            One simple view for the day — Legacy K9 checks off each visit as
            care happens. Photos from visits show up in your library.
          </p>

          {home.pets.length > 0 ? (
            <div className="sit-pets-reassure">
              <p className="sit-pets-label">Your pets on this sit</p>
              <ul className="sit-pets-row">
                {home.pets.map((pet) => (
                  <li key={pet.id}>
                    {pet.photo_url ? (
                      <img src={pet.photo_url} alt="" />
                    ) : (
                      <span aria-hidden>{pet.name.slice(0, 1)}</span>
                    )}
                    <div>
                      <strong>{pet.name}</strong>
                      <em>
                        {[pet.breed, speciesLabel(pet.species)]
                          .filter(Boolean)
                          .join(' · ') || speciesLabel(pet.species)}
                      </em>
                      {pet.medical_notes ? (
                        <small>{pet.medical_notes}</small>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <ul className="day-tracker sit-day-list">
            {sitDays.map((day) => {
              const labels = sittingVisitLabels(day.visits_planned)
              const done = Math.min(
                day.visits_completed,
                day.visits_planned,
              )
              return (
                <li key={day.id} className="sit-day-block">
                  <div className="sit-day-head">
                    <strong>{formatLocalDate(day.service_date)}</strong>
                    <span className={`sit-day-status status-${day.status}`}>
                      {done}/{day.visits_planned} done
                    </span>
                  </div>
                  <ul className="sit-visit-checks" aria-label="Visits today">
                    {labels.map((label, i) => {
                      const checked = i < done
                      return (
                        <li
                          key={`${day.id}-${label}`}
                          className={checked ? 'checked' : ''}
                        >
                          <span
                            className={`sit-check${checked ? ' on' : ''}`}
                            aria-hidden
                          >
                            {checked ? '✓' : ''}
                          </span>
                          <span>{label}</span>
                        </li>
                      )
                    })}
                  </ul>
                </li>
              )
            })}
          </ul>

          <button
            type="button"
            className="btn-ghost solid sit-photos-btn"
            onClick={onOpenLibrary}
          >
            View & upload care photos
          </button>
        </div>
      ) : null}

      <div className="portal-actions-row">
        <button type="button" className="btn-ghost solid" onClick={onOpenLibrary}>
          Library
        </button>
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
