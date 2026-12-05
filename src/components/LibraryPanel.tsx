import {
  LIBRARY_CATEGORIES,
  LIBRARY_LINK_DISCLAIMER,
  LibraryItemList,
  categoryHasPlaceholdersOnly,
  libraryItemsForCategory,
} from '../library'

/** Staff-facing Resource Library — same catalog as the client portal. */
export function LibraryPanel() {
  return (
    <section className="library-panel" aria-label="Resource Library">
      <header className="library-panel-head">
        <h2>Library</h2>
        <p>
          Balanced K9 training books, trainer websites, and placeholder slots
          for articles and resources.
        </p>
        <p className="library-panel-disclaimer">{LIBRARY_LINK_DISCLAIMER}</p>
      </header>

      <div className="library-panel-grid">
        {LIBRARY_CATEGORIES.map((category) => {
          const items = libraryItemsForCategory(category.id)
          const placeholdersOnly = categoryHasPlaceholdersOnly(category.id)
          return (
            <article key={category.id} className="library-panel-card">
              <div className="library-panel-card-top">
                <h3>{category.title}</h3>
                {placeholdersOnly ? (
                  <span className="library-placeholder-tag">Placeholder</span>
                ) : null}
              </div>
              <p className="library-panel-summary">{category.summary}</p>
              <LibraryItemList items={items} />
            </article>
          )
        })}
      </div>
    </section>
  )
}
