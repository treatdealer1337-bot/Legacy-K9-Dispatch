/**
 * Resource Library catalog.
 * Books + trainer websites from Chase; placeholders remain for articles/resources.
 *
 * Linking rules:
 * - Informational referrals only (no affiliate / Associates / monetization)
 * - No affiliation framing with authors or trainers
 * - Empty `url` when a link cannot be verified — never guess
 */

import type { LibraryCategory, LibraryItem } from './types'

export const LIBRARY_CATEGORIES: LibraryCategory[] = [
  {
    id: 'books',
    title: 'Books',
    summary: 'Foundational reading for balanced K9 training and handling.',
  },
  {
    id: 'trainers',
    title: 'Trainer websites',
    summary:
      'Official sites for trainers Chase named. This list is incomplete — Chase trailed off before finishing a third entry; nothing invented was added.',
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

export const LIBRARY_ITEMS: LibraryItem[] = [
  {
    id: 'book-yin-how-to-behave',
    categoryId: 'books',
    title: 'How to Behave So Your Dog Behaves',
    author: 'Dr. Sophia Yin',
    authorCredit: 'chase',
    blurb:
      'Science-based dog behavior and training theory applied to everyday manners.',
    status: 'catalog',
    url: 'https://cattledogpublishing.com/publication/how-to-behave-so-your-dog-behaves/',
    linkKind: 'informational',
  },
  {
    id: 'book-miklosi-the-dog',
    categoryId: 'books',
    title: 'The Dog: A Natural History',
    author: 'Ádám Miklósi',
    authorCredit: 'corrected',
    authorNote:
      'Published author is Ádám Miklósi (Princeton University Press). Chase recalled “Adam McCloskey,” which does not match the published credit.',
    blurb:
      'Illustrated natural history of dogs — evolution, cognition, behavior, and the human–dog bond.',
    status: 'catalog',
    url: 'https://press.princeton.edu/books/hardcover/9780691176932/the-dog',
    linkKind: 'informational',
  },
  {
    id: 'book-ritland-team-dog',
    categoryId: 'books',
    title: 'Team Dog: How to Train Your Dog—the Navy SEAL Way',
    author: 'Mike Ritland',
    authorCredit: 'verified',
    authorNote:
      'Author verified from publisher listing (Penguin Random House / G.P. Putnam’s Sons). Chase named the title only; author was not supplied by Chase.',
    blurb:
      'Former Navy SEAL working-dog trainer on trust, leadership, and obedience for companion dogs. Gary Brozek is listed as coauthor on the publisher page.',
    status: 'catalog',
    url: 'https://www.penguinrandomhouse.com/books/316443/team-dog-by-mike-ritland/',
    linkKind: 'informational',
  },
  {
    id: 'trainer-ivan-balabanov',
    categoryId: 'trainers',
    title: 'Ivan Balabanov',
    author: 'Ivan Balabanov',
    authorCredit: 'corrected',
    authorNote:
      'Correct published spelling is Balabanov (Training Without Conflict). Chase’s note used “Balbanov.”',
    blurb:
      'Training Without Conflict — working / sport / behavior methodology from Ivan Balabanov.',
    status: 'catalog',
    url: 'https://www.trainingwithoutconflict.com/',
    linkKind: 'informational',
  },
  {
    id: 'trainer-jay-jack',
    categoryId: 'trainers',
    title: 'Jay Jack',
    author: 'Jay Jack',
    authorCredit: 'verified',
    authorNote:
      'Heard as “Jayjack.” Verified public name is Jay Jack (Next Level Dogs / GRC Dogsports founder).',
    blurb:
      'Next Level Dogs — play-based, relationship-focused training; founder of GRC Dogsports.',
    status: 'catalog',
    url: 'https://nldogs.com/',
    linkKind: 'informational',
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

/** @deprecated Use LIBRARY_ITEMS — kept so older imports keep working during the PR. */
export const LIBRARY_PLACEHOLDER_ITEMS = LIBRARY_ITEMS

export function libraryItemsForCategory(
  categoryId: LibraryCategory['id'],
): LibraryItem[] {
  return LIBRARY_ITEMS.filter((i) => i.categoryId === categoryId)
}

export function categoryHasPlaceholdersOnly(
  categoryId: LibraryCategory['id'],
): boolean {
  const items = libraryItemsForCategory(categoryId)
  return items.length > 0 && items.every((i) => i.status === 'placeholder')
}
