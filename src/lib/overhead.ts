import { createId } from '../utils'

const STORAGE_KEY = 'lk9-overhead-expenses'

export type OverheadCategory =
  | 'fuel'
  | 'supplies'
  | 'insurance'
  | 'subscriptions'
  | 'other'

export type OverheadKind = 'one_time' | 'recurring'

export type OverheadRecurrence = 'weekly' | 'monthly' | 'yearly'

export interface OverheadExpense {
  id: string
  label: string
  category: OverheadCategory
  amount: number
  kind: OverheadKind
  /** YYYY-MM-DD — incurred date (one-time) or recurrence start (recurring). */
  date: string
  recurrence?: OverheadRecurrence
  /** Optional compressed JPEG/PNG data URL */
  receiptDataUrl?: string
  notes?: string
  createdAt: string
}

export const OVERHEAD_CATEGORY_LABELS: Record<OverheadCategory, string> = {
  fuel: 'Fuel',
  supplies: 'Supplies',
  insurance: 'Insurance',
  subscriptions: 'Subscriptions',
  other: 'Other',
}

export function loadOverheadExpenses(): OverheadExpense[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as OverheadExpense[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (e) =>
        e &&
        typeof e.id === 'string' &&
        typeof e.amount === 'number' &&
        Number.isFinite(e.amount),
    )
  } catch {
    return []
  }
}

export function saveOverheadExpenses(list: OverheadExpense[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* ignore quota / private mode */
  }
}

export function upsertOverheadExpense(
  expense: OverheadExpense,
  list: OverheadExpense[],
): OverheadExpense[] {
  const next = [...list]
  const idx = next.findIndex((e) => e.id === expense.id)
  if (idx >= 0) next[idx] = expense
  else next.unshift(expense)
  saveOverheadExpenses(next)
  return next
}

export function deleteOverheadExpense(
  id: string,
  list: OverheadExpense[],
): OverheadExpense[] {
  const next = list.filter((e) => e.id !== id)
  saveOverheadExpenses(next)
  return next
}

export function createOverheadExpense(
  input: Omit<OverheadExpense, 'id' | 'createdAt'>,
): OverheadExpense {
  return {
    ...input,
    id: createId('oh'),
    createdAt: new Date().toISOString(),
  }
}

/** Downscale receipt image for localStorage. */
export async function compressReceipt(
  file: Blob,
  maxEdge = 1280,
  quality = 0.72,
): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Could not read receipt image')
  }
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', quality)
}
