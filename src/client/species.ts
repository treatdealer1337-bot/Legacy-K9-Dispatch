/** Portal pet species: dog, cat, or open-ended other. */

export type PetSpecies = 'dog' | 'cat' | 'other'

export const PET_SPECIES_ORDER: PetSpecies[] = ['dog', 'cat', 'other']

export const PET_SPECIES_LABEL: Record<PetSpecies, string> = {
  dog: 'Dog',
  cat: 'Cat',
  other: 'Other',
}

export function normalizeSpecies(value: string | null | undefined): PetSpecies {
  const raw = (value ?? '').trim().toLowerCase()
  if (raw === 'cat') return 'cat'
  if (raw === 'other') return 'other'
  if (raw === 'dog' || raw === '' || raw === 'canine') return 'dog'
  // Legacy free-text rows that are not dog/cat map to other
  return 'other'
}

export function speciesLabel(value: string | null | undefined): string {
  const kind = normalizeSpecies(value)
  if (kind !== 'other') return PET_SPECIES_LABEL[kind]
  const raw = (value ?? '').trim()
  if (!raw || raw.toLowerCase() === 'other') return 'Other'
  return raw
}

/** Breed field label: breed for dog/cat, type for other animals. */
export function breedFieldLabel(species: PetSpecies): string {
  return species === 'other' ? 'Type (optional)' : 'Breed (optional)'
}

export function breedFieldPlaceholder(species: PetSpecies): string {
  if (species === 'cat') return 'Domestic shorthair, Siamese…'
  if (species === 'other') return 'Bird, rabbit, guinea pig…'
  return 'Mix, Labrador…'
}

export function petSectionTitle(pets: { species?: string | null }[]): string {
  if (pets.length === 0) return 'Your pets'
  const kinds = new Set(pets.map((p) => normalizeSpecies(p.species)))
  if (kinds.size === 1 && kinds.has('dog')) return 'Your dogs'
  if (kinds.size === 1 && kinds.has('cat')) return 'Your cats'
  return 'Your pets'
}

export function emptyPetsLead(petsLength: number): string {
  if (petsLength > 0) return ''
  return 'Add your first dog, cat, or other pet to get started.'
}
