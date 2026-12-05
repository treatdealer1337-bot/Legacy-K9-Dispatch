/** Shared Resource Library types — placeholder catalog for balanced K9 training. */

export type LibraryCategoryId = 'books' | 'articles' | 'resources'

export interface LibraryCategory {
  id: LibraryCategoryId
  title: string
  summary: string
}

export interface LibraryItem {
  id: string
  categoryId: LibraryCategoryId
  title: string
  blurb: string
  /** Always placeholder until Chase feeds real material. */
  status: 'placeholder'
}
