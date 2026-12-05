import {
  LIBRARY_CATEGORIES,
  LIBRARY_LINK_DISCLAIMER,
  LibraryItemList,
  categoryHasPlaceholdersOnly,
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
          Balanced K9 training books, trainer websites, and placeholders for
          articles and resources Chase will expand later.
        </p>
      </header>

      <div className="portal-card">
        <p className="card-lead library-intro">{LIBRARY_LINK_DISCLAIMER}</p>
      </div>

      {LIBRARY_CATEGORIES.map((category) => {
        const items = libraryItemsForCategory(category.id)
        const placeholdersOnly = categoryHasPlaceholdersOnly(category.id)
        return (
          <div key={category.id} className="portal-card library-category-card">
            <div className="card-head">
              <h2>{category.title}</h2>
              {placeholdersOnly ? (
                <span className="library-placeholder-tag">Placeholder</span>
              ) : null}
            </div>
            <p className="card-lead">{category.summary}</p>
            <LibraryItemList items={items} />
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
