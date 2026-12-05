import type { PortalServiceId } from '../client/services'
import type { Household } from '../types'
import { CLASS_LABELS, isAddressLocked, petNames } from '../utils'
import { ClientRateCardEditor } from './ClientRateCardEditor'

interface DirectoryPanelProps {
  households: Household[]
  /** LH-14 — save one line on the modular per-client rate card. */
  onClientRateLineChange?: (
    householdId: string,
    serviceId: PortalServiceId,
    amount: number,
  ) => void
}

function formatAddress(hh: Household): string {
  const a = hh.address
  const parts = [a.line1, a.line2, a.city, a.state, a.postalCode].filter(
    (p) => p && p.trim() && p !== 'TBD',
  )
  return parts.length ? parts.join(', ') : 'Address not set'
}

export function DirectoryPanel({
  households,
  onClientRateLineChange,
}: DirectoryPanelProps) {
  const sorted = [...households].sort((a, b) => a.name.localeCompare(b.name))

  return (
    <section className="directory" aria-label="Client directory">
      <p className="directory-lead">
        Long-term client directory (not the weekly schedule). Owner, structured
        address for future directions, notes, and a modular custom visit-rate
        card per client (placeholders until Chase’s spreadsheet — no standard
        pricing). {sorted.length} households on file from Week 47 + archive
        names.
      </p>
      <ul className="directory-list">
        {sorted.map((hh) => (
          <li key={hh.id} className="directory-card">
            <div className="directory-top">
              <h3>{hh.name}</h3>
              <span className={`class-pill class-${hh.classification}`}>
                {CLASS_LABELS[hh.classification]}
              </span>
            </div>
            <p className="pet-list">{petNames(hh)}</p>
            <p className="dir-meta">
              <span className="dir-label">Owner</span>{' '}
              {hh.ownerName?.trim() || '—'}
            </p>
            <p className="dir-meta">
              <span className="dir-label">Contact</span>{' '}
              {hh.contactName?.trim() || '—'}
              {hh.phone ? ` · ${hh.phone}` : ''}
            </p>
            <p className="dir-address">
              <span className="dir-label">Address</span> {formatAddress(hh)}
              {isAddressLocked(hh) ? (
                <span className="lock-badge" title="Verified — locked">
                  {' '}
                  Locked · {hh.address.verifiedBy}
                </span>
              ) : (
                <span className="unlock-badge"> Unverified</span>
              )}
            </p>
            <p className="dir-meta">
              <span className="dir-label">Notes</span>{' '}
              {hh.notes?.trim() || hh.careInstructions?.trim() || '—'}
            </p>
            {onClientRateLineChange ? (
              <div className="dir-price">
                <ClientRateCardEditor
                  household={hh}
                  onSaveLine={(serviceId, amount) =>
                    onClientRateLineChange(hh.id, serviceId, amount)
                  }
                />
              </div>
            ) : null}
            {hh.recurringSlots?.length ? (
              <p className="dir-meta">
                Recurring slots: {hh.recurringSlots.join(', ')}
              </p>
            ) : null}
            {hh.walkWindows
              ? (
                  <p className="dir-meta">
                    <span className="dir-label">Walk windows</span>{' '}
                    {(
                      ['morning', 'afternoon', 'evening', 'late'] as const
                    )
                      .filter((slot) => hh.walkWindows?.[slot])
                      .map((slot) => {
                        const w = hh.walkWindows![slot]!
                        return `${slot} ${w.start}–${w.end}${w.hard ? ' (hard)' : ''}`
                      })
                      .join(' · ')}
                  </p>
                )
              : null}
            {hh.routePairWithHouseholdId ? (
              <p className="dir-meta">
                <span className="dir-label">Route pair</span>{' '}
                {households.find((x) => x.id === hh.routePairWithHouseholdId)
                  ?.name ?? hh.routePairWithHouseholdId}{' '}
                (same-band when booked)
              </p>
            ) : null}
            {hh.handlerRestrictions.length > 0 ? (
              <p className="dir-warn">
                Restricted: {hh.handlerRestrictions.join(', ')}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
