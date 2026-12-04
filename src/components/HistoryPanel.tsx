import type { ChangeLogEntry, ChangeSource } from '../types'

const SOURCE_LABEL: Record<ChangeSource, string> = {
  seed: 'Seed data',
  voice: 'Voice PTT',
  manual: 'Manual insert',
  dispatch: 'Dispatch action',
}

interface HistoryPanelProps {
  entries: ChangeLogEntry[]
}

export function HistoryPanel({ entries }: HistoryPanelProps) {
  const newestFirst = [...entries].reverse()

  return (
    <section className="history-panel" aria-label="Change history">
      <p className="directory-lead">
        Log of calendar changes — timestamp and how it got in. Use this if
        something looks off.
      </p>
      {newestFirst.length === 0 ? (
        <p className="empty">No changes logged yet.</p>
      ) : (
        <ul className="history-list">
          {newestFirst.map((entry) => (
            <li key={entry.id} className="history-card">
              <div className="history-top">
                <span className={`source-pill source-${entry.source}`}>
                  {SOURCE_LABEL[entry.source]}
                </span>
                <time dateTime={entry.at}>
                  {new Date(entry.at).toLocaleString()}
                </time>
              </div>
              <p className="history-summary">{entry.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
