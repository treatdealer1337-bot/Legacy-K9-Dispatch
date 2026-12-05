/**
 * Resource Library placeholder catalog.
 * Chase will replace these stubs with real balanced K9 training material later.
 * No content ingestion beyond this framework.
 */

import type { LibraryCategory, LibraryItem } from './types'

export const LIBRARY_CATEGORIES: LibraryCategory[] = [
  {
    id: 'books',
    title: 'Books',
    summary: 'Foundational reading for balanced K9 training and handling.',
  },
  {
    id: 'articles',
    title: 'Articles',
    summary: 'Shorter pieces on pressure, timing, and everyday drills.',
  },
  {
    id: 'resources',
    title: 'Resources',
    summary: 'Checklists, glossaries, and links staff can hand to clients.',
  },
]

export const LIBRARY_PLACEHOLDER_ITEMS: LibraryItem[] = [
  {
    id: 'book-placeholder-foundation',
    categoryId: 'books',
    title: 'Placeholder — balanced foundations',
    blurb:
      'Slot for a core book on fair pressure, clear markers, and calm handler presence. Content TBD.',
    status: 'placeholder',
  },
  {
    id: 'book-placeholder-reactivity',
    categoryId: 'books',
    title: 'Placeholder — reactivity & threshold work',
    blurb:
      'Slot for reading on threshold management and structured outings. Content TBD.',
    status: 'placeholder',
  },
  {
    id: 'article-placeholder-leash',
    categoryId: 'articles',
    title: 'Placeholder — leash manners article',
    blurb:
      'Short article slot: loose leash, handler position, and when to reset. Content TBD.',
    status: 'placeholder',
  },
  {
    id: 'article-placeholder-place',
    categoryId: 'articles',
    title: 'Placeholder — place / settle article',
    blurb:
      'Short article slot: place command, duration, and household calm. Content TBD.',
    status: 'placeholder',
  },
  {
    id: 'resource-placeholder-glossary',
    categoryId: 'resources',
    title: 'Placeholder — Legacy K9 glossary',
    blurb:
      'Shared terms handlers and clients use (marker, release, threshold, etc.). Content TBD.',
    status: 'placeholder',
  },
  {
    id: 'resource-placeholder-homework',
    categoryId: 'resources',
    title: 'Placeholder — session homework sheet',
    blurb:
      'Printable / shareable drill sheet after a lesson. Content TBD.',
    status: 'placeholder',
  },
]

export function libraryItemsForCategory(
  categoryId: LibraryCategory['id'],
): LibraryItem[] {
  return LIBRARY_PLACEHOLDER_ITEMS.filter((i) => i.categoryId === categoryId)
}
