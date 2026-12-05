import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { clearDraft, loadDraft, saveDraft } from './drafts'
import type { PortalHome, PortalPet } from './portalApi'
import { RATE_PLACEHOLDER } from './pricing'
import { ProfilePhotoAlbum } from './ProfilePhotoAlbum'
import {
  PORTAL_SERVICES,
  SERVICES_SELECTABLE,
  SITTING_FREQUENCY,
  getPortalService,
  sittingVisitLabels,
  type PortalServiceId,
} from './services'
import {
  absorbServicesFromQuery,
  saveSelectedServices,
  toggleSelectedService,
} from './serviceSelection'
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
  const [openVisit, setOpenVisit] = useState<{
    dayId: string
    label: string
    index: number
    completed: boolean
    serviceDate: string
  } | null>(null)
  const [seenKeys, setSeenKeys] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('lk9-sit-visit-seen')
      if (!raw) return new Set()
      return new Set(JSON.parse(raw) as string[])
    } catch {
      return new Set()
    }
  })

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
  const [selectedServices, setSelectedServices] = useState<PortalServiceId[]>(
    () => absorbServicesFromQuery(),
  )
  const [requestBusy, setRequestBusy] = useState(false)
  const [requestMsg, setRequestMsg] = useState<string | null>(null)
  const selectedSet = useMemo(
    () => new Set(selectedServices),
    [selectedServices],
  )
  const selectable =
    home.servicesSelectable !== false && SERVICES_SELECTABLE

  useEffect(() => {
    const merged = absorbServicesFromQuery()
    setSelectedServices(merged)
  }, [])

  function toggleService(id: PortalServiceId) {
    if (!selectable) return
    setSelectedServices((prev) => {
      const next = toggleSelectedService(prev, id)
      saveSelectedServices(next)
      return next
    })
  }

  function primaryActionFor(id: PortalServiceId) {
    const service = getPortalService(id)
    if (!service) return
    if (service.kind === 'walk') {
      onWalkIntake()
      return
    }
    if (service.kind === 'sit') {
      onSittingIntake()
      return
    }
    void requestBooking(id)
  }

  async function requestBooking(id: PortalServiceId) {
    if (!home.canBook) {
      setRequestMsg('Finish profile and care agreement before requesting.')
      return
    }
    setRequestBusy(true)
    setRequestMsg(null)
    try {
      const { error } = await clientSupabase.rpc('create_portal_booking', {
        request: {
          serviceType: id,
          notes: `Selected from services guide (${RATE_PLACEHOLDER})`,
          petIds: home.pets.map((p) => p.id),
        },
      })
      if (error) throw error
      setRequestMsg(`Request sent for ${getPortalService(id)?.title ?? id}.`)
      await onRefresh()
    } catch (err) {
      setRequestMsg(
        err instanceof Error ? err.message : 'Could not send request',
      )
    } finally {
      setRequestBusy(false)
    }
  }

  async function requestSelected() {
    if (selectedServices.length === 0) {
      setRequestMsg('Select at least one service first.')
      return
    }
    const walks = selectedServices.filter(
      (id) => getPortalService(id)?.kind === 'walk',
    )
    const sits = selectedServices.filter(
      (id) => getPortalService(id)?.kind === 'sit',
    )
    const addons = selectedServices.filter(
      (id) => getPortalService(id)?.kind === 'addon',
    )
    if (walks.length > 0) {
      onWalkIntake()
      return
    }
    if (sits.length > 0) {
      onSittingIntake()
      return
    }
    for (const id of addons) {
      await requestBooking(id)
    }
  }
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
          Select what you want from the guide. Rates stay {RATE_PLACEHOLDER}{' '}
          until a handler sets your household amount. Walks open walk intake;
          sitting opens pet-sitting intake; add-ons send a portal request.
        </p>
        {!selectable ? (
          <p className="select-lock">Not selectable yet</p>
        ) : (
          <p className="select-lock live">Selectable</p>
        )}

        <ul className="home-service-guide" role="list">
          {PORTAL_SERVICES.map((service) => {
            const checked = selectedSet.has(service.id)
            const rowId = `home-svc-${service.id}`
            const actionLabel =
              service.kind === 'walk'
                ? walkDone
                  ? 'Update walk intake'
                  : 'Walk intake'
                : service.kind === 'sit'
                  ? sitFreq
                    ? `Sitting intake · ${SITTING_FREQUENCY[sitFreq].label}`
                    : 'Pet-sitting intake'
                  : 'Request add-on'
            return (
              <li key={service.id}>
                <div
                  className={`home-guide-row${checked ? ' is-selected' : ''}${
                    service.kind === 'sit' ? ' is-sit' : ''
                  }`}
                >
                  <label className="home-guide-main" htmlFor={rowId}>
                    <span className="guide-check">
                      <input
                        id={rowId}
                        type="checkbox"
                        checked={checked}
                        disabled={!selectable}
                        onChange={() => toggleService(service.id)}
                      />
                    </span>
                    <span className="guide-body">
                      <span className="service-kicker">{service.kicker}</span>
                      <span className="guide-title-row">
                        <strong>{service.title}</strong>
                        <span className="guide-price">{RATE_PLACEHOLDER}</span>
                      </span>
                      <span className="guide-desc">{service.summary}</span>
                      <span className="service-meta">{service.duration}</span>
                    </span>
                  </label>
                  <button
                    type="button"
                    className={
                      service.kind === 'sit' ? 'btn-sit' : 'btn-primary'
                    }
                    disabled={requestBusy}
                    onClick={() => primaryActionFor(service.id)}
                  >
                    {actionLabel}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>

        {selectedServices.length > 0 ? (
          <div className="actions service-selection-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={requestBusy}
              onClick={() => void requestSelected()}
            >
              Continue with {selectedServices.length} selected
            </button>
          </div>
        ) : null}
        {requestMsg ? (
          <p className="card-lead" role="status">
            {requestMsg}
          </p>
        ) : null}
        {home.bookings.length > 0 ? (
          <div className="recent-requests">
            <p className="sit-pets-label">Recent requests</p>
            <ul>
              {home.bookings.slice(0, 5).map((b) => (
                <li key={b.id}>
                  <strong>
                    {getPortalService(b.service_type)?.title ?? b.service_type}
                  </strong>
                  <span>
                    {b.status}
                    {b.created_at
                      ? ` · ${formatLocalDate(b.created_at.slice(0, 10))}`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {sitDays.length > 0 ? (
        <div className="portal-card sit-card sit-day-simple">
          <h2>Your sit days</h2>
          <p className="card-lead">
            Each visit has its own checkmark from the day totals. Tap a visit
            for the care note, photos, and message status.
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
                      const key = `${day.id}:${i}`
                      const hasUpdate = checked
                      const unseen = hasUpdate && !seenKeys.has(key)
                      return (
                        <li key={key} className={checked ? 'checked' : ''}>
                          <button
                            type="button"
                            className="sit-visit-open"
                            onClick={() =>
                              setOpenVisit({
                                dayId: day.id,
                                label,
                                index: i,
                                completed: checked,
                                serviceDate: day.service_date,
                              })
                            }
                          >
                            <span
                              className={`sit-check${checked ? ' on' : ''}`}
                              aria-hidden
                            >
                              {checked ? '✓' : ''}
                            </span>
                            <span className="sit-visit-label">
                              {label}
                              {unseen ? (
                                <em className="sit-msg-dot" title="New message">
                                  New
                                </em>
                              ) : null}
                            </span>
                          </button>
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

      {openVisit ? (
        <div className="sit-visit-sheet" role="dialog" aria-modal="true">
          <button
            type="button"
            className="sit-visit-backdrop"
            aria-label="Close"
            onClick={() => setOpenVisit(null)}
          />
          <div className="sit-visit-panel">
            <header>
              <h3>
                {openVisit.label} · {formatLocalDate(openVisit.serviceDate)}
              </h3>
              <button
                type="button"
                className="btn-ghost tiny"
                onClick={() => setOpenVisit(null)}
              >
                Close
              </button>
            </header>
            <p className="sit-visit-status">
              {openVisit.completed
                ? 'Visit completed (day totals)'
                : 'Not completed yet'}
              {openVisit.completed &&
              !seenKeys.has(`${openVisit.dayId}:${openVisit.index}`) ? (
                <span className="sit-msg-dot inline">New message</span>
              ) : null}
            </p>
            <p className="card-lead">
              {openVisit.completed
                ? `Legacy K9 checked in for the ${openVisit.label.toLowerCase()} visit. Short summary: pets were seen, watered, and settled.`
                : 'Care notes and photos will show here after this visit is marked done.'}
            </p>
            <div className="sit-visit-photos">
              <p className="sit-pets-label">Walk / visit photos</p>
              {home.pets.filter((p) => p.photo_url).length > 0 ? (
                <ul>
                  {home.pets
                    .filter((p) => p.photo_url)
                    .map((p) => (
                      <li key={p.id}>
                        <img src={p.photo_url!} alt={p.name} />
                        <span>{p.name}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="card-lead">
                  No photos on this visit yet — open the library to add or
                  review.
                </p>
              )}
              <button
                type="button"
                className="btn-ghost solid"
                onClick={onOpenLibrary}
              >
                Open photo library
              </button>
            </div>
            {openVisit.completed ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const key = `${openVisit.dayId}:${openVisit.index}`
                  setSeenKeys((prev) => {
                    const next = new Set(prev)
                    next.add(key)
                    try {
                      localStorage.setItem(
                        'lk9-sit-visit-seen',
                        JSON.stringify([...next]),
                      )
                    } catch {
                      /* ignore */
                    }
                    return next
                  })
                  setOpenVisit(null)
                }}
              >
                Mark message read
              </button>
            ) : null}
          </div>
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
