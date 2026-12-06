import type { ReactNode } from 'react'
import type { AppView } from '../types'

export type MoreDestination = Exclude<
  AppView,
  'today' | 'schedule' | 'more'
>

interface MoreItem {
  id: MoreDestination
  title: string
  blurb: string
  badge?: number
  urgency?: 'urgent' | 'soon' | null
}

interface MorePanelProps {
  pendingCount: number
  navUrgency: 'urgent' | 'soon' | null
  messagesUnread?: number
  onOpen: (view: MoreDestination) => void
}

const CORE_ITEMS: Omit<MoreItem, 'badge' | 'urgency'>[] = [
  {
    id: 'directory',
    title: 'Directory',
    blurb: 'Households, contacts, windows, typical rates',
  },
  {
    id: 'earnings',
    title: 'Earnings',
    blurb: 'Week totals and set booking rates',
  },
  {
    id: 'actionable',
    title: 'Pending',
    blurb: 'Confirm visits & review portal K9 requests',
  },
  {
    id: 'portal-messages',
    title: 'K9 messages',
    blurb: 'Screen portal clients without sharing a personal phone',
  },
  {
    id: 'portal-invites',
    title: 'Portal invites',
    blurb: 'Create invite links, copy URL, or text via SMS',
  },
]

const EXTRA_ITEMS: Omit<MoreItem, 'badge' | 'urgency'>[] = [
  {
    id: 'voice',
    title: 'Voice commands',
    blurb: 'Hold-to-talk or type add / move / cancel',
  },
  {
    id: 'free-time',
    title: 'Free time',
    blurb: 'Shared and solo gaps · optional alerts',
  },
  {
    id: 'photo-backup',
    title: 'Photo backup',
    blurb: 'Background sync for visit photos',
  },
  {
    id: 'history',
    title: 'Activity',
    blurb: 'Change log for this board',
  },
  {
    id: 'library',
    title: 'Library',
    blurb: 'Staff resource catalog',
  },
]

/**
 * Secondary handler tools — keeps primary chrome to Today · Schedule · More.
 */
export function MorePanel({
  pendingCount,
  navUrgency,
  messagesUnread = 0,
  onOpen,
}: MorePanelProps) {
  const core: MoreItem[] = CORE_ITEMS.map((item) => {
    if (item.id === 'actionable') {
      return { ...item, badge: pendingCount, urgency: navUrgency }
    }
    if (item.id === 'portal-messages' && messagesUnread > 0) {
      return { ...item, badge: messagesUnread }
    }
    return item
  })

  return (
    <section className="more-panel" aria-label="More">
      <header className="more-panel-head">
        <h2>More</h2>
        <p>Directory, money, and tools that stay out of the daily path.</p>
      </header>

      <ul className="more-list" aria-label="Daily tools">
        {core.map((item) => (
          <li key={item.id}>
            <MoreRow item={item} onOpen={onOpen} />
          </li>
        ))}
      </ul>

      <p className="more-section-label">Extras</p>
      <ul className="more-list" aria-label="Extra tools">
        {EXTRA_ITEMS.map((item) => (
          <li key={item.id}>
            <MoreRow item={item} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function MoreRow({
  item,
  onOpen,
}: {
  item: MoreItem
  onOpen: (view: MoreDestination) => void
}) {
  const hasPending = item.badge != null && item.badge > 0
  return (
    <button
      type="button"
      className={`more-row${hasPending ? ' has-pending' : ''}`}
      onClick={() => onOpen(item.id)}
      aria-label={
        hasPending ? `${item.title}, ${item.badge} pending` : item.title
      }
    >
      <span className="more-row-text">
        <strong>{item.title}</strong>
        <span>{item.blurb}</span>
      </span>
      <span className="more-row-meta">
        {hasPending ? (
          <span className="actionable-count-badge has-items is-glowing">
            {item.badge}
          </span>
        ) : null}
        {item.urgency ? (
          <span className={`actionable-urgency-pill is-${item.urgency}`}>
            {item.urgency === 'urgent' ? 'Now' : 'Soon'}
          </span>
        ) : null}
        <span className="more-row-chevron" aria-hidden="true">
          ›
        </span>
      </span>
    </button>
  )
}

interface MoreSubHeadProps {
  title: string
  onBack: () => void
  children?: ReactNode
}

/** Compact back chrome for More destinations. */
export function MoreSubHead({ title, onBack, children }: MoreSubHeadProps) {
  return (
    <header className="more-subhead">
      <button type="button" className="btn-ghost solid more-back" onClick={onBack}>
        ← More
      </button>
      <div>
        <h2>{title}</h2>
        {children}
      </div>
    </header>
  )
}
