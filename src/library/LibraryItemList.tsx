import type { LibraryItem } from './types'

function authorCreditLabel(item: LibraryItem): string | null {
  if (!item.author) return null
  if (item.authorCredit === 'verified') return 'Author verified (not from Chase)'
  if (item.authorCredit === 'corrected') return 'Name/spelling corrected from published source'
  return null
}

export function LibraryItemList({ items }: { items: LibraryItem[] }) {
  return (
    <ul className="library-item-list">
      {items.map((item) => {
        const credit = authorCreditLabel(item)
        return (
          <li key={item.id} className="library-item">
            <div className="library-item-top">
              <strong>{item.title}</strong>
              {item.status === 'placeholder' ? (
                <span className="library-placeholder-tag">Placeholder</span>
              ) : null}
            </div>
            {item.author ? (
              <p className="library-item-author">
                {item.author}
                {credit ? (
                  <span className="library-author-credit"> · {credit}</span>
                ) : null}
              </p>
            ) : null}
            {item.authorNote ? (
              <p className="library-item-author-note">{item.authorNote}</p>
            ) : null}
            <span className="library-item-blurb">{item.blurb}</span>
            {item.url ? (
              <a
                className="library-item-link"
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Informational link (no affiliation)
              </a>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
