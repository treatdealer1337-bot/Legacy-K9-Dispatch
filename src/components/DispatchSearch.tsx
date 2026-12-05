import { useMemo, useState } from 'react'
import {
  formatHouseholdAddress,
  googleMapsDirectionsUrl,
  searchPetsOnDay,
} from '../lib/routing'
import type { Household, Visit } from '../types'

interface DispatchSearchProps {
  directory: Household[]
  dayVisits: Visit[]
  dayLabel: string
}

export function DispatchSearch({
  directory,
  dayVisits,
  dayLabel,
}: DispatchSearchProps) {
  const [query, setQuery] = useState('')
  const hits = useMemo(
    () => searchPetsOnDay({ query, directory, dayVisits }),
    [query, directory, dayVisits],
  )

  return (
    <div className="dispatch-search">
      <label className="dispatch-search-field">
        <span className="visually-hidden">Search pets</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Search pets — “Molly address”'
          autoComplete="off"
        />
      </label>
      {query.trim() && hits.length === 0 ? (
        <p className="dispatch-search-empty">No pet match for “{query.trim()}”.</p>
      ) : null}
      {hits.length > 0 ? (
        <ul className="dispatch-search-hits">
          {hits.map((hit) => {
            const addr = formatHouseholdAddress(hit.household)
            const maps = googleMapsDirectionsUrl(hit.household)
            const who =
              hit.assignees.length > 0
                ? hit.assignees.join(' + ')
                : 'not grabbed yet'
            return (
              <li key={`${hit.household.id}-${hit.petName}`}>
                <strong>{hit.petName}</strong>
                <span className="hit-hh">{hit.household.name}</span>
                <span className="hit-addr">
                  {addr || 'Address not set'}
                  {hit.household.address.verifiedBy
                    ? ` · locked ${hit.household.address.verifiedBy}`
                    : ''}
                </span>
                <span className="hit-who">
                  {dayLabel}: {who}
                </span>
                {hit.visitSummaries.length > 0 ? (
                  <span className="hit-visits">
                    {hit.visitSummaries.join(' · ')}
                  </span>
                ) : (
                  <span className="hit-visits">No visit on this day</span>
                )}
                {maps ? (
                  <a
                    className="hit-maps"
                    href={maps}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Get directions
                  </a>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
