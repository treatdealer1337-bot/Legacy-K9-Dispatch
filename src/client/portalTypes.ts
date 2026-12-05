export interface PortalPet {
  id?: string
  name: string
  photoUrl?: string | null
}

export interface PortalHousehold {
  householdId: string
  name: string
  ownerName?: string
  contactName?: string
  phone?: string | null
  classification?: string | null
  defaultService?: string | null
  typicalPrice?: number | null
  careInstructions?: string | null
  notes?: string | null
  galleryPhotoUrl?: string | null
  pets: PortalPet[]
}

export interface PortalRequest {
  id: string
  status: string
  payload: Record<string, unknown>
  createdAt: string
}

export interface PortalMember {
  userId: string
  role: string
  displayName: string
  joinedAt: string
  isYou?: boolean
}

export interface PortalHome {
  ok: boolean
  linked: boolean
  hasProfile: boolean
  profile?: Record<string, unknown> | null
  phone?: string | null
  household: PortalHousehold | null
  requests: PortalRequest[]
  members?: PortalMember[]
  inviteCode?: string | null
  warning?: string
}

export function petDisplayPhotos(household: PortalHousehold | null): PortalPet[] {
  if (!household?.pets?.length) return []
  const seen = new Set<string>()
  const out: PortalPet[] = []
  for (const pet of household.pets) {
    const key = pet.photoUrl || pet.name
    if (seen.has(key)) continue
    seen.add(key)
    out.push(pet)
  }
  if (out.length === 0 && household.galleryPhotoUrl) {
    out.push({ name: household.name, photoUrl: household.galleryPhotoUrl })
  }
  return out
}

export function petNamesLabel(household: PortalHousehold | null): string {
  if (!household?.pets?.length) return household?.name ?? 'your pets'
  const names = household.pets.map((p) => p.name).filter(Boolean)
  if (names.length === 0) return household.name
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} & ${names[1]}`
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}
