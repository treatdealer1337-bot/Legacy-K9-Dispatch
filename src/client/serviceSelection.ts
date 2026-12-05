import {
  isPortalServiceId,
  type PortalServiceId,
} from './services'

export const SELECTED_SERVICES_KEY = 'lk9-selected-services'

export function loadSelectedServices(): PortalServiceId[] {
  try {
    const raw = localStorage.getItem(SELECTED_SERVICES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (id): id is PortalServiceId =>
        typeof id === 'string' && isPortalServiceId(id),
    )
  } catch {
    return []
  }
}

export function saveSelectedServices(ids: PortalServiceId[]): void {
  const unique = [...new Set(ids.filter(isPortalServiceId))]
  try {
    localStorage.setItem(SELECTED_SERVICES_KEY, JSON.stringify(unique))
  } catch {
    /* ignore quota / private mode */
  }
}

export function toggleSelectedService(
  ids: PortalServiceId[],
  id: PortalServiceId,
): PortalServiceId[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

/** Read `?services=walk,pet_sit` and merge into local selection. */
export function absorbServicesFromQuery(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): PortalServiceId[] {
  const params = new URLSearchParams(search)
  const raw = params.get('services')
  if (!raw) return loadSelectedServices()
  const fromQuery = raw
    .split(',')
    .map((s) => s.trim())
    .filter(isPortalServiceId)
  const merged = [...new Set([...loadSelectedServices(), ...fromQuery])]
  saveSelectedServices(merged)
  return merged
}

export function portalUrlForSelection(ids: PortalServiceId[]): string {
  if (ids.length === 0) return '/client.html'
  return `/client.html?services=${encodeURIComponent(ids.join(','))}`
}
