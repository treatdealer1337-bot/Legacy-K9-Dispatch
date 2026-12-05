/** Portal pet kinds: dog, cat, common pets, or write-your-own. */

export type CommonPetValue =
  | 'dog'
  | 'cat'
  | 'bird'
  | 'rabbit'
  | 'guinea_pig'
  | 'hamster'
  | 'ferret'
  | 'fish'
  | 'turtle'
  | 'reptile'

/** Sentinel for the dropdown’s free-text option (not stored as species). */
export const WRITE_YOUR_OWN_VALUE = '__write_your_own__' as const

export type PetPickerValue = CommonPetValue | typeof WRITE_YOUR_OWN_VALUE

export interface CommonPetOption {
  value: CommonPetValue
  label: string
}

export const COMMON_PET_OPTIONS: CommonPetOption[] = [
  { value: 'dog', label: 'Dog' },
  { value: 'cat', label: 'Cat' },
  { value: 'bird', label: 'Bird' },
  { value: 'rabbit', label: 'Rabbit' },
  { value: 'guinea_pig', label: 'Guinea pig' },
  { value: 'hamster', label: 'Hamster' },
  { value: 'ferret', label: 'Ferret' },
  { value: 'fish', label: 'Fish' },
  { value: 'turtle', label: 'Turtle / tortoise' },
  { value: 'reptile', label: 'Reptile' },
]

const COMMON_BY_VALUE = new Map(
  COMMON_PET_OPTIONS.map((o) => [o.value, o] as const),
)

const COMMON_BY_LABEL = new Map(
  COMMON_PET_OPTIONS.map((o) => [o.label.toLowerCase(), o] as const),
)

/** @deprecated Prefer CommonPetValue / stored species string; kept for drafts. */
export type PetSpecies = string

export function isCommonPetValue(value: string): value is CommonPetValue {
  return COMMON_BY_VALUE.has(value as CommonPetValue)
}

export function normalizeSpecies(value: string | null | undefined): string {
  const raw = (value ?? '').trim()
  if (!raw) return 'dog'
  const lower = raw.toLowerCase().replace(/\s+/g, '_')
  if (lower === 'canine') return 'dog'
  if (isCommonPetValue(lower)) return lower
  const byLabel = COMMON_BY_LABEL.get(raw.toLowerCase())
  if (byLabel) return byLabel.value
  // Free-text / open-ended other pets (birds written as “parrot”, etc.)
  return raw
}

export function speciesLabel(value: string | null | undefined): string {
  const kind = normalizeSpecies(value)
  const known = COMMON_BY_VALUE.get(kind as CommonPetValue)
  if (known) return known.label
  if (!kind || kind.toLowerCase() === 'other') return 'Other'
  return kind
}

export function pickerValueFromSpecies(species: string): PetPickerValue {
  const kind = normalizeSpecies(species)
  if (isCommonPetValue(kind)) return kind
  return WRITE_YOUR_OWN_VALUE
}

export function speciesFromPicker(
  picker: PetPickerValue,
  customText: string,
): string {
  if (picker !== WRITE_YOUR_OWN_VALUE) return picker
  const custom = customText.trim()
  return custom || 'other'
}

/** Breed field label: breed for dog/cat, type for other animals. */
export function breedFieldLabel(species: string): string {
  const kind = normalizeSpecies(species)
  return kind === 'dog' || kind === 'cat' ? 'Breed (optional)' : 'Type (optional)'
}

export function breedFieldPlaceholder(species: string): string {
  const kind = normalizeSpecies(species)
  if (kind === 'cat') return 'Domestic shorthair, Siamese…'
  if (kind === 'dog') return 'Mix, Labrador…'
  if (kind === 'bird') return 'Parrot, cockatiel…'
  if (kind === 'rabbit') return 'Holland lop…'
  return 'Any details that help the handler'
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
