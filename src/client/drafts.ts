/** Autosave form drafts so a mid-subway signature isn't lost.
 * Scoped by auth user when available so two clients on one browser don't collide.
 */

function draftKey(key: string): string {
  try {
    const raw = localStorage.getItem('l9k-client-auth')
    if (raw) {
      const parsed = JSON.parse(raw) as { user?: { id?: string } }
      if (parsed?.user?.id) return `l9k-draft:${parsed.user.id}:${key}`
    }
  } catch {
    /* ignore */
  }
  return `l9k-draft:${key}`
}

export function loadDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(draftKey(key))
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function saveDraft(key: string, value: unknown): void {
  try {
    localStorage.setItem(draftKey(key), JSON.stringify(value))
  } catch {
    /* ignore quota */
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(draftKey(key))
  } catch {
    /* ignore */
  }
}
