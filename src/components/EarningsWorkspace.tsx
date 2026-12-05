import { useState } from 'react'
import { CURRENT_WEEK } from '../data/weeks'
import type { Household, Visit } from '../types'
import { EarningsPanel } from './EarningsPanel'
import { WeeklyTaxExportPanel } from './WeeklyTaxExportPanel'

type EarningsTab = 'dashboard' | 'tax-export'

interface EarningsWorkspaceProps {
  visits: Visit[]
  directory: Household[]
  weekNumber?: number
}

/**
 * Keeps the live earnings dashboard and weekly tax export as sibling panels
 * under one Earnings nav item — shared data, separate modules.
 */
export function EarningsWorkspace({
  visits,
  directory,
  weekNumber = CURRENT_WEEK,
}: EarningsWorkspaceProps) {
  const [tab, setTab] = useState<EarningsTab>('dashboard')

  return (
    <div className="earnings-workspace">
      <nav
        className="earnings-subtabs"
        role="tablist"
        aria-label="Earnings sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dashboard'}
          className={`day-tab${tab === 'dashboard' ? ' active' : ''}`}
          onClick={() => setTab('dashboard')}
        >
          Dashboard
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'tax-export'}
          className={`day-tab${tab === 'tax-export' ? ' active' : ''}`}
          onClick={() => setTab('tax-export')}
        >
          Tax export
        </button>
      </nav>

      {tab === 'dashboard' ? (
        <EarningsPanel visits={visits} directory={directory} />
      ) : (
        <WeeklyTaxExportPanel
          visits={visits}
          directory={directory}
          weekNumber={weekNumber}
        />
      )}
    </div>
  )
}
