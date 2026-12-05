import { useEffect, useRef, useState } from 'react'
import { UNASSIGNED_WALK_REMINDER } from '../lib/dayCoverage'
import { serviceLabelForVisit } from '../lib/earnings'
import type { Household, LogisticsFlag, Partner, Visit } from '../types'
import { STATUS_LABELS, borderClass, petNames } from '../utils'
import { PriceOverrideControl } from './PriceOverrideControl'

interface VisitCardProps {
  visit: Visit
  household: Household
  flags: LogisticsFlag[]
  isNew?: boolean
  onStatus: (id: string, status: Visit['status']) => void
  onConfirmVisit: (id: string) => void
  onClaim: (id: string, partner: Partner) => void
  onClaimBoth: (id: string) => void
  onCancel: (id: string) => void
  onUncancel: (id: string) => void
  onDelete: (id: string) => void
  onPriceChange?: (id: string, price: number) => void
  onClientRateChange?: (householdId: string, price: number) => void
}

export function VisitCard({
  visit,
  household,
  flags,
  isNew = false,
  onStatus,
  onConfirmVisit,
  onClaim,
  onClaimBoth,
  onCancel,
  onUncancel,
  onDelete,
  onPriceChange,
  onClientRateChange,
}: VisitCardProps) {
  const done = visit.status === 'completed'
  const canceled = visit.status === 'canceled'
  const dim = done || canceled
  const chaseOn = visit.claimedBy.includes('Chase')
  const christinaOn = visit.claimedBy.includes('Christina')
  const bothAllowed =
    !household.handlerRestrictions.includes('Chase') &&
    !household.handlerRestrictions.includes('Christina')
  const bothOn = chaseOn && christinaOn
  const dualHint =
    visit.serviceType === 'meet_and_greet' ||
    visit.serviceType === 'crew' ||
    household.pets.length >= 4
  const [bothMenuOpen, setBothMenuOpen] = useState(false)
  const bothMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!bothMenuOpen) return
    const onDoc = (e: MouseEvent) => {
      if (!bothMenuRef.current?.contains(e.target as Node)) {
        setBothMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [bothMenuOpen])

  return (
    <article
      className={`job-card ${borderClass(visit)}${dim ? ' is-done' : ''}${canceled ? ' is-canceled' : ''}${isNew ? ' is-new' : ''}`}
    >
      {isNew ? (
        <span className="new-badge" aria-label="Needs confirmation">
          New
        </span>
      ) : null}
      {isNew ? <span className="new-sparkle" aria-hidden="true" /> : null}
      <button
        type="button"
        className={`check-btn${done ? ' checked' : ''}`}
        aria-label={done ? 'Mark incomplete' : 'Mark complete'}
        disabled={canceled || isNew}
        title={isNew ? 'Confirm the visit before marking complete' : undefined}
        onClick={() =>
          onStatus(visit.id, done ? 'confirmed' : 'completed')
        }
      >
        {done ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : null}
      </button>

      <div className="job-body">
        <div className="job-top">
          <h3 className="job-name">{household.name}</h3>
        </div>

        {household.pets.length > 1 ||
        (household.pets[0] &&
          household.pets[0].nickname?.toLowerCase() !==
            household.name.toLowerCase() &&
          (household.pets[0].nickname ||
            household.pets[0].name.toLowerCase() !==
              household.name.toLowerCase())) ? (
          <p className="pet-list">{petNames(household)}</p>
        ) : null}

        <div className="job-meta">
          <span className={`status-pill status-${visit.status}`}>
            {STATUS_LABELS[visit.status]}
          </span>
          <span className="window-pill">{visit.timeWindow}</span>
          {visit.hardTime ? (
            <span className="hard-time">{visit.hardTime}</span>
          ) : null}
          <span className="job-type-pill">{labelService(visit)}</span>
          {bothOn ? <span className="both-pill">Both handlers</span> : null}
        </div>

        {onPriceChange ? (
          <div className="job-price">
            <PriceOverrideControl
              compact
              label="Booking price"
              amount={visit.price}
              status={visit.priceStatus ?? 'tbd'}
              onSave={(price) => onPriceChange(visit.id, price)}
              onSaveAsClientRate={
                onClientRateChange
                  ? (price) => onClientRateChange(household.id, price)
                  : undefined
              }
            />
          </div>
        ) : null}

        {visit.notes ? <p className="job-notes">{visit.notes}</p> : null}

        {!canceled &&
        !done &&
        visit.claimedBy.length === 0 &&
        (visit.status === 'confirmed' ||
          visit.status === 'pending' ||
          visit.status === 'requested') ? (
          <p className="unassigned-reminder">{UNASSIGNED_WALK_REMINDER}</p>
        ) : null}

        {visit.sitCare ? (
          <div className="sit-care">
            {visit.sitCare.feeding ? (
              <p>
                <strong>Feed:</strong> {visit.sitCare.feeding}
              </p>
            ) : null}
            {visit.sitCare.medication ? (
              <p>
                <strong>Meds:</strong> {visit.sitCare.medication}
              </p>
            ) : null}
            {visit.sitCare.letOut ? (
              <p>
                <strong>Let-out:</strong> {visit.sitCare.letOut}
              </p>
            ) : null}
          </div>
        ) : null}

        {visit.cancellation ? (
          <p className="cancel-log">
            Canceled {new Date(visit.cancellation.at).toLocaleString()}
            {visit.cancellation.reason
              ? ` — ${visit.cancellation.reason}`
              : ''}
          </p>
        ) : null}

        {flags.length > 0 ? (
          <ul className="flag-list">
            {flags.map((f) => (
              <li key={f.message} className={`flag flag-${f.level}`}>
                {f.message}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="card-actions">
          {!canceled ? (
            <>
              <button
                type="button"
                className={`mini-btn${isNew || visit.status === 'pending' || visit.status === 'requested' ? ' confirm-emphasis' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onConfirmVisit(visit.id)
                }}
              >
                {isNew ||
                visit.status === 'pending' ||
                visit.status === 'requested'
                  ? 'Confirm visit'
                  : 'Confirm'}
              </button>
              <button
                type="button"
                className="mini-btn danger"
                onClick={(e) => {
                  e.stopPropagation()
                  onCancel(visit.id)
                }}
              >
                Cancel visit
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="mini-btn confirm-emphasis"
                onClick={(e) => {
                  e.stopPropagation()
                  onUncancel(visit.id)
                }}
              >
                Uncancel
              </button>
              <button
                type="button"
                className="mini-btn danger"
                onClick={(e) => {
                  e.stopPropagation()
                  if (
                    window.confirm(
                      `Delete this canceled visit for ${household.name}? This cannot be undone.`,
                    )
                  ) {
                    onDelete(visit.id)
                  }
                }}
              >
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      <div className="claim-col" role="group" aria-label="Claim visit">
        <ClaimButton
          partner="Chase"
          active={chaseOn}
          disabled={canceled || done}
          restricted={household.handlerRestrictions.includes('Chase')}
          onClick={() => onClaim(visit.id, 'Chase')}
        />
        <ClaimButton
          partner="Christina"
          active={christinaOn}
          disabled={canceled || done}
          restricted={household.handlerRestrictions.includes('Christina')}
          onClick={() => onClaim(visit.id, 'Christina')}
        />
        {bothAllowed ? (
          <div className="claim-more" ref={bothMenuRef}>
            <button
              type="button"
              className={`grab-btn claim-more-btn${bothOn ? ' claimed' : ''}`}
              disabled={canceled || done}
              aria-expanded={bothMenuOpen}
              aria-haspopup="menu"
              title="More claim options"
              onClick={() => setBothMenuOpen((o) => !o)}
            >
              ···
            </button>
            {bothMenuOpen ? (
              <div className="claim-overflow" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className={`grab-btn both-btn${bothOn ? ' claimed' : ''}`}
                  disabled={canceled || done}
                  aria-pressed={bothOn}
                  title={
                    dualHint
                      ? 'Assign both handlers (meet-and-greet / multi-dog)'
                      : 'Assign both handlers'
                  }
                  onClick={() => {
                    onClaimBoth(visit.id)
                    setBothMenuOpen(false)
                  }}
                >
                  {bothOn ? 'Both on' : 'Both handlers'}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  )
}

function ClaimButton({
  partner,
  active,
  disabled,
  restricted,
  onClick,
}: {
  partner: Partner
  active: boolean
  disabled: boolean
  restricted: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`grab-btn${active ? ' claimed' : ''}${partner === 'Christina' ? ' christina' : ''}${restricted ? ' restricted' : ''}`}
      disabled={disabled || restricted}
      title={restricted ? `${partner} restricted for this household` : undefined}
      onClick={onClick}
      aria-pressed={active}
    >
      {restricted ? 'N/A' : active ? partner : 'Grab'}
    </button>
  )
}

function labelService(visit: Visit): string {
  if (visit.serviceType === 'pet_sit' && visit.durationMin >= 240) {
    return 'Pet sitting · day stay'
  }
  return serviceLabelForVisit(visit)
}
