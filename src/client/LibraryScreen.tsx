import {
  LIBRARY_CATEGORIES,
  libraryItemsForCategory,
} from '../library'

interface LibraryScreenProps {
  onBack: () => void
}

export function LibraryScreen({ onBack }: LibraryScreenProps) {
  return (
    <section className="portal-screen" aria-label="Resource Library">
      <header className="portal-hero compact">
        <p className="brand-mark">Legacy K9 Handling</p>
        <h1>Library</h1>
        <p>
          Balanced K9 training reading and resources. Placeholders for now —
          Chase will add real material later.
        </p>
      </header>

      <div className="portal-card">
        <p className="card-lead library-intro">
          Browse by books, articles, and resources. Nothing here is live
          curriculum yet — structure only.
        </p>
      </div>

      {LIBRARY_CATEGORIES.map((category) => {
        const items = libraryItemsForCategory(category.id)
        return (
          <div key={category.id} className="portal-card library-category-card">
            <div className="card-head">
              <h2>{category.title}</h2>
              <span className="library-placeholder-tag">Placeholder</span>
            </div>
            <p className="card-lead">{category.summary}</p>
            <ul className="library-item-list">
              {items.map((item) => (
                <li key={item.id} className="library-item">
                  <strong>{item.title}</strong>
                  <span>{item.blurb}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      <div className="actions">
        <button type="button" className="btn-ghost solid" onClick={onBack}>
          Back to home
        </button>
      </div>
    </section>
  )
}
