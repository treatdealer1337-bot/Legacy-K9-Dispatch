import { formatReferralDisplay } from '../client/referralSource'
import type { ActionableItem } from '../lib/actionableItems'
import {
  checklistStateLabel,
  formatBookingDates,
  formatPortalAddress,
  type PortalChecklistItem,
  type PortalPetDetail,
  type StaffPortalClientDetail,
} from '../lib/portalClientDetail'

interface PendingPortalDetailPanelProps {
  item: ActionableItem
  detail: StaffPortalClientDetail | null
  loading: boolean
  error: string | null
  busy: boolean
  onBack: () => void
  onConfirm: () => void
  onReject: () => void
  /** Open in-app K9 messaging with this portal client (no personal phone). */
  onMessageClient?: () => void
}

export function PendingPortalDetailPanel({
  item,
  detail,
  loading,
  error,
  busy,
  onBack,
  onConfirm,
  onReject,
  onMessageClient,
}: PendingPortalDetailPanelProps) {
  const client = detail?.client
  const title = client?.fullName || item.title
  const booking = detail?.booking

  return (
    <section className="pending-portal-detail" aria-label="Portal client detail">
      <header className="pending-portal-detail-head">
        <button type="button" className="btn-ghost solid more-back" onClick={onBack}>
          ← Pending
        </button>
        <div>
          <p className="pending-portal-kicker">Portal · K9 request</p>
          <h2>{title}</h2>
          <p className="pending-portal-sub">
            {booking
              ? `${booking.serviceLabel} · ${formatBookingDates(booking)}`
              : item.subtitle}
          </p>
        </div>
      </header>

      <p className="directory-lead">
        Review what this client completed in the portal before you Confirm or
        Reject. Use phone, email, and address to set a meet-and-greet — and to
        judge whether the request looks legitimate.
      </p>

      {loading ? (
        <p className="actionable-empty-note" role="status">
          Loading portal client detail…
        </p>
      ) : null}

      {error ? (
        <p className="pending-portal-error" role="alert">
          {error}
        </p>
      ) : null}

      {!loading && detail ? (
        <>
          <ChecklistSection items={detail.checklist} />

          <section className="pending-portal-block" aria-label="Contact and address">
            <h3>Contact</h3>
            <dl className="pending-portal-dl">
              <DetailRow label="Name" value={client?.fullName} />
              <DetailRow
                label="Phone"
                value={client?.phone}
                href={client?.phone ? `tel:${client.phone}` : undefined}
              />
              <DetailRow
                label="Email"
                value={client?.email}
                href={client?.email ? `mailto:${client.email}` : undefined}
              />
              <DetailRow
                label="Address"
                value={formatPortalAddress(client) || null}
              />
              <DetailRow
                label="Emergency"
                value={
                  [client?.emergencyName, client?.emergencyPhone]
                    .filter(Boolean)
                    .join(' · ') || null
                }
              />
              <DetailRow
                label="Vet"
                value={
                  [client?.vetName, client?.vetPhone].filter(Boolean).join(' · ') ||
                  null
                }
              />
              <DetailRow
                label="Found Legacy K9"
                value={formatReferralDisplay(
                  client?.referralSource,
                  client?.referralDetail,
                )}
              />
              <DetailRow
                label="Onboarded"
                value={client?.onboardedAt?.slice(0, 10) ?? null}
              />
            </dl>
          </section>

          <section className="pending-portal-block" aria-label="Pets">
            <h3>K9 / pets</h3>
            {detail.pets.length === 0 ? (
              <p className="pending-portal-muted">No pets saved on this portal account.</p>
            ) : (
              <ul className="pending-portal-pet-list">
                {detail.pets.map((pet) => (
                  <PetCard key={pet.id} pet={pet} />
                ))}
              </ul>
            )}
          </section>

          {detail.walkIntake ? (
            <section className="pending-portal-block" aria-label="Walk intake">
              <h3>Walk intake</h3>
              <dl className="pending-portal-dl">
                <DetailRow
                  label="Meet & greet"
                  value={
                    detail.walkIntake.meetAndGreetRequested
                      ? 'Requested'
                      : 'Not requested'
                  }
                />
                <DetailRow
                  label="Meet notes"
                  value={detail.walkIntake.meetAndGreetNotes}
                />
                <DetailRow
                  label="Aggressive"
                  value={yesNo(detail.walkIntake.isAggressive)}
                />
                <DetailRow label="Calm" value={yesNo(detail.walkIntake.isCalm)} />
                <DetailRow
                  label="Loves people"
                  value={yesNo(detail.walkIntake.lovesPeople)}
                />
                <DetailRow
                  label="Medicine"
                  value={
                    detail.walkIntake.medicineRelevant
                      ? detail.walkIntake.medicineNotes || 'Relevant (no notes)'
                      : 'Not relevant'
                  }
                />
                <DetailRow
                  label="Completed"
                  value={detail.walkIntake.completedAt?.slice(0, 10) ?? null}
                />
              </dl>
            </section>
          ) : null}

          {detail.sittingIntake ? (
            <section className="pending-portal-block" aria-label="Sitting intake">
              <h3>Sitting intake</h3>
              <dl className="pending-portal-dl">
                <DetailRow
                  label="Sit dates"
                  value={
                    detail.sittingIntake.dateStart && detail.sittingIntake.dateEnd
                      ? `${detail.sittingIntake.dateStart} → ${detail.sittingIntake.dateEnd}`
                      : detail.sittingIntake.dateStart || null
                  }
                />
                <DetailRow
                  label="Visits / day"
                  value={
                    detail.sittingIntake.visitsPerDay != null
                      ? String(detail.sittingIntake.visitsPerDay)
                      : null
                  }
                />
                <DetailRow label="Notes" value={detail.sittingIntake.notes} />
              </dl>
            </section>
          ) : null}

          <section className="pending-portal-block" aria-label="Booking request">
            <h3>Booking request</h3>
            <dl className="pending-portal-dl">
              <DetailRow
                label="Service"
                value={booking?.serviceLabel ?? item.subtitle}
              />
              <DetailRow
                label="Dates"
                value={
                  booking
                    ? formatBookingDates(booking)
                    : null
                }
              />
              <DetailRow label="Notes" value={booking?.notes ?? item.notes} />
              <DetailRow
                label="Submitted"
                value={booking?.createdAt?.slice(0, 16)?.replace('T', ' ') ?? null}
              />
              <DetailRow
                label="Care agreement"
                value={
                  detail.waiver
                    ? `${detail.waiver.version} · signed ${detail.waiver.signedAt.slice(0, 10)}`
                    : 'Not found'
                }
              />
            </dl>
          </section>
        </>
      ) : null}

      <div className="actionable-actions pending-portal-actions" role="group" aria-label="Pending actions">
        {onMessageClient ? (
          <button
            type="button"
            className="mini-btn actionable-message"
            disabled={busy || loading || !item.clientUserId}
            onClick={onMessageClient}
          >
            Message client
          </button>
        ) : null}
        <button
          type="button"
          className="mini-btn confirm-emphasis actionable-approve"
          disabled={busy || loading}
          onClick={onConfirm}
        >
          {busy ? 'Working…' : 'Confirm booking'}
        </button>
        <button
          type="button"
          className="mini-btn danger actionable-reject"
          disabled={busy || loading}
          onClick={onReject}
        >
          Reject booking
        </button>
      </div>
    </section>
  )
}

function ChecklistSection({ items }: { items: PortalChecklistItem[] }) {
  const done = items.filter((i) => i.state === 'done').length
  const actionable = items.filter((i) => i.state !== 'na')
  return (
    <section className="pending-portal-block" aria-label="Portal completion checklist">
      <div className="pending-portal-block-top">
        <h3>Portal checklist</h3>
        <span className="pending-portal-check-count">
          {done}/{actionable.length} done
        </span>
      </div>
      <ul className="pending-portal-checklist">
        {items.map((item) => (
          <li
            key={item.id}
            className={`pending-portal-check is-${item.state}`}
          >
            <span className="pending-portal-check-mark" aria-hidden="true">
              {item.state === 'done'
                ? '✓'
                : item.state === 'partial'
                  ? '·'
                  : item.state === 'na'
                    ? '–'
                    : '✗'}
            </span>
            <div className="pending-portal-check-body">
              <div className="pending-portal-check-row">
                <strong>{item.label}</strong>
                <span className={`pending-portal-check-pill is-${item.state}`}>
                  {checklistStateLabel(item.state)}
                </span>
              </div>
              {item.detail ? (
                <p className="pending-portal-check-detail">{item.detail}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function PetCard({ pet }: { pet: PortalPetDetail }) {
  return (
    <li className="pending-portal-pet">
      <div className="pending-portal-pet-top">
        <strong>{pet.name}</strong>
        <span className="pending-portal-pet-species">{pet.species}</span>
      </div>
      <dl className="pending-portal-dl compact">
        <DetailRow label="Breed" value={pet.breed} />
        <DetailRow
          label="Age"
          value={pet.ageYears != null ? `${pet.ageYears} yr` : null}
        />
        <DetailRow label="Temperament / behavior" value={pet.behavioralNotes} />
        <DetailRow label="Medical notes" value={pet.medicalNotes} />
        <DetailRow label="Feeding" value={pet.feedingSchedule} />
        <DetailRow
          label="Pet vet"
          value={[pet.vetName, pet.vetPhone].filter(Boolean).join(' · ') || null}
        />
      </dl>
    </li>
  )
}

function DetailRow({
  label,
  value,
  href,
}: {
  label: string
  value: string | null | undefined
  href?: string
}) {
  const display = value?.trim() ? value.trim() : '—'
  return (
    <div className="pending-portal-row">
      <dt>{label}</dt>
      <dd>
        {href && value?.trim() ? (
          <a href={href}>{display}</a>
        ) : (
          display
        )}
      </dd>
    </div>
  )
}

function yesNo(value: boolean | null | undefined): string | null {
  if (value == null) return null
  return value ? 'Yes' : 'No'
}
