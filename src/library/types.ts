/** Shared Resource Library types — balanced K9 training catalog. */

export type LibraryCategoryId =
  | 'books'
  | 'articles'
  | 'resources'
  | 'trainers'

export interface LibraryCategory {
  id: LibraryCategoryId
  title: string
  summary: string
}

/**
 * Outbound links are informational referrals only.
 * No affiliate tags, Amazon Associates, monetization, or affiliation framing.
 * Leave `url` empty when a link cannot be verified — never guess.
 */
export type LibraryLinkKind = 'informational'

export type LibraryItemStatus = 'placeholder' | 'catalog'

/** How the author/name was established when Chase did not supply it. */
export type LibraryAuthorCredit =
  | 'chase'
  | 'verified'
  | 'corrected'

export interface LibraryItem {
  id: string
  categoryId: LibraryCategoryId
  title: string
  blurb: string
  status: LibraryItemStatus
  /** Display author or trainer name when known. */
  author?: string
  /**
   * `verified` = looked up (not supplied by Chase).
   * `corrected` = Chase’s name/spelling was wrong; published form used.
   * `chase` = taken from Chase as given.
   */
  authorCredit?: LibraryAuthorCredit
  /** Optional note shown under the author (e.g. verification source). */
  authorNote?: string
  /** Verified official/publisher/reputable page only; empty if unverified. */
  url?: string
  linkKind?: LibraryLinkKind
}

export const LIBRARY_LINK_DISCLAIMER =
  'Outbound links are informational referrals only. Legacy K9 Handling is not affiliated with these authors, publishers, or trainers, and uses no affiliate or monetized links.'
