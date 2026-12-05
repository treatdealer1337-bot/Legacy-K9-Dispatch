import {
  LIBRARY_CATEGORIES,
  libraryItemsForCategory,
} from '../library'

/** Staff-facing Resource Library — same placeholder catalog as the client portal. */
export function LibraryPanel() {
  return (
    <section className="library-panel" aria-label="Resource Library">
      <header className="library-panel-head">
        <h2>Library</h2>
        <p>
          Balanced K9 training books, articles, and resources. Placeholder
          organization only — Chase feeds real material later.
        </p>
      </header>

      <div className="library-panel-grid">
        {LIBRARY_CATEGORIES.map((category) => {
          const items = libraryItemsForCategory(category.id)
          return (
            <article key={category.id} className="library-panel-card">
              <div className="library-panel-card-top">
                <h3>{category.title}</h3>
                <span className="library-placeholder-tag">Placeholder</span>
              </div>
              <p className="library-panel-summary">{category.summary}</p>
              <ul className="library-item-list">
                {items.map((item) => (
                  <li key={item.id} className="library-item">
                    <strong>{item.title}</strong>
                    <span>{item.blurb}</span>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
    </section>
  )
}
