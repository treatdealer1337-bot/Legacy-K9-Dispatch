import { useState, type FormEvent } from 'react'
import {
  OVERHEAD_CATEGORY_LABELS,
  compressReceipt,
  createOverheadExpense,
  deleteOverheadExpense,
  upsertOverheadExpense,
  type OverheadCategory,
  type OverheadExpense,
  type OverheadKind,
  type OverheadRecurrence,
} from '../../lib/overhead'
import { formatMoneyExact } from '../../lib/earnings'

interface EarningsOverheadSectionProps {
  expenses: OverheadExpense[]
  onChange: (next: OverheadExpense[]) => void
}

const CATEGORIES = Object.keys(
  OVERHEAD_CATEGORY_LABELS,
) as OverheadCategory[]

/** Local overhead CRUD — parked behind Earnings More. */
export function EarningsOverheadSection({
  expenses,
  onChange,
}: EarningsOverheadSectionProps) {
  const [showAdd, setShowAdd] = useState(false)

  return (
    <div className="earnings-section">
      <div className="earnings-section-head">
        <h3>Overhead</h3>
        <button
          type="button"
          className="mini-btn confirm-emphasis"
          onClick={() => setShowAdd((o) => !o)}
        >
          {showAdd ? 'Close' : 'Add expense'}
        </button>
      </div>
      <p className="earnings-section-lead">
        Fuel, supplies, insurance, subscriptions — one-time or recurring.
        Optional receipt stays on this device.
      </p>
      {showAdd ? (
        <OverheadForm
          onCancel={() => setShowAdd(false)}
          onSave={(expense) => {
            onChange(upsertOverheadExpense(expense, expenses))
            setShowAdd(false)
          }}
        />
      ) : null}
      {expenses.length === 0 ? (
        <p className="empty">No overhead logged yet.</p>
      ) : (
        <ul className="overhead-list">
          {expenses.map((expense) => (
            <li key={expense.id} className="overhead-card">
              <div className="overhead-top">
                <div>
                  <h4>{expense.label}</h4>
                  <p className="overhead-meta">
                    {OVERHEAD_CATEGORY_LABELS[expense.category]} ·{' '}
                    {expense.kind === 'recurring'
                      ? `Recurring ${expense.recurrence ?? 'monthly'}`
                      : 'One-time'}{' '}
                    · {expense.date}
                  </p>
                </div>
                <strong>{formatMoneyExact(expense.amount)}</strong>
              </div>
              {expense.notes ? (
                <p className="overhead-notes">{expense.notes}</p>
              ) : null}
              {expense.receiptDataUrl ? (
                <a
                  className="overhead-receipt"
                  href={expense.receiptDataUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View receipt
                </a>
              ) : null}
              <button
                type="button"
                className="mini-btn danger"
                onClick={() =>
                  onChange(deleteOverheadExpense(expense.id, expenses))
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function OverheadForm({
  onSave,
  onCancel,
}: {
  onSave: (expense: OverheadExpense) => void
  onCancel: () => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<OverheadCategory>('fuel')
  const [amount, setAmount] = useState('')
  const [kind, setKind] = useState<OverheadKind>('one_time')
  const [recurrence, setRecurrence] =
    useState<OverheadRecurrence>('monthly')
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onReceipt(file: File | null) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const dataUrl = await compressReceipt(file)
      setReceiptDataUrl(dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read receipt')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = Math.max(0, Number.parseFloat(amount) || 0)
    if (!label.trim()) {
      setError('Add a short label')
      return
    }
    onSave(
      createOverheadExpense({
        label: label.trim(),
        category,
        amount: parsed,
        kind,
        date,
        recurrence: kind === 'recurring' ? recurrence : undefined,
        receiptDataUrl,
        notes: notes.trim() || undefined,
      }),
    )
  }

  return (
    <form className="overhead-form" onSubmit={submit}>
      <label>
        Label
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Gas · week fill-up"
          required
        />
      </label>
      <label>
        Category
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as OverheadCategory)}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {OVERHEAD_CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Amount
        <input
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </label>
      <label>
        Type
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as OverheadKind)}
        >
          <option value="one_time">One-time</option>
          <option value="recurring">Recurring</option>
        </select>
      </label>
      {kind === 'recurring' ? (
        <label>
          Repeats
          <select
            value={recurrence}
            onChange={(e) =>
              setRecurrence(e.target.value as OverheadRecurrence)
            }
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </label>
      ) : null}
      <label>
        {kind === 'recurring' ? 'Starts' : 'Date'}
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </label>
      <label>
        Notes
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional"
        />
      </label>
      <label className="overhead-receipt-upload">
        Receipt (optional)
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => void onReceipt(e.target.files?.[0] ?? null)}
        />
      </label>
      {receiptDataUrl ? (
        <p className="overhead-meta">Receipt attached</p>
      ) : null}
      {error ? (
        <p className="flag flag-warn" role="alert">
          {error}
        </p>
      ) : null}
      <div className="price-override-actions">
        <button
          type="submit"
          className="mini-btn confirm-emphasis"
          disabled={busy}
        >
          Save expense
        </button>
        <button type="button" className="mini-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
