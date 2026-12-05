import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  backupVisitPhotos,
  formatBackupCadenceLabel,
  loadVisitPhotoBackupPrefs,
  maybeRunVisitPhotoBackup,
  saveVisitPhotoBackupCadence,
  type VisitPhotoBackupCadence,
  type VisitPhotoBackupPrefs,
} from '../lib/visitPhotos'
import { MoreSubHead } from './MorePanel'

interface PhotoBackupPanelProps {
  onBack: () => void
}

/**
 * Single More setting for visit-photo backup — one toggle, optional cadence.
 */
export function PhotoBackupPanel({ onBack }: PhotoBackupPanelProps) {
  const [prefs, setPrefs] = useState<VisitPhotoBackupPrefs>(
    loadVisitPhotoBackupPrefs,
  )
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const enabled = prefs.cadence !== 'off'

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void (async () => {
      const result = await maybeRunVisitPhotoBackup(supabase)
      if (cancelled || !result.ran) return
      setPrefs(loadVisitPhotoBackupPrefs())
      if (result.uploaded > 0) {
        setFlash(
          `Backed up ${result.uploaded} photo${result.uploaded === 1 ? '' : 's'}.`,
        )
      }
    })()
    return () => {
      cancelled = true
    }
  }, [enabled, prefs.cadence])

  function onToggle(on: boolean) {
    const cadence: VisitPhotoBackupCadence = on ? 'daily' : 'off'
    saveVisitPhotoBackupCadence(cadence)
    setPrefs(loadVisitPhotoBackupPrefs())
    setFlash(on ? 'Background backup on (daily).' : 'Background backup off.')
  }

  function onCadence(cadence: Exclude<VisitPhotoBackupCadence, 'off'>) {
    saveVisitPhotoBackupCadence(cadence)
    setPrefs(loadVisitPhotoBackupPrefs())
  }

  async function runNow() {
    setBusy(true)
    setFlash(null)
    try {
      const result = await backupVisitPhotos(supabase, { force: true })
      setPrefs(loadVisitPhotoBackupPrefs())
      if (result.uploaded > 0) {
        setFlash(
          `Backed up ${result.uploaded} photo${result.uploaded === 1 ? '' : 's'}.`,
        )
      } else if (result.attempted === 0) {
        setFlash('Nothing pending — all local photos already synced.')
      } else {
        setFlash(
          `${result.failed} stayed local — cloud storage may still be closed.`,
        )
      }
    } catch (err) {
      setFlash(err instanceof Error ? err.message : 'Backup failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="more-destination" aria-label="Photo backup">
      <MoreSubHead title="Photo backup" onBack={onBack}>
        <p>
          Visit photos stay on this phone first. Turn on background sync when
          cloud storage is ready.
        </p>
      </MoreSubHead>

      <div className="visit-photo-backup-prefs more-photo-backup">
        <label className="free-time-check">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
          />
          Background backup
        </label>

        {enabled ? (
          <label className="free-time-pref">
            <span>How often</span>
            <select
              value={prefs.cadence}
              onChange={(e) =>
                onCadence(e.target.value as Exclude<VisitPhotoBackupCadence, 'off'>)
              }
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
        ) : null}

        <p className="free-time-pref-hint">
          {enabled
            ? `${formatBackupCadenceLabel(prefs.cadence)} · last run: ${
                prefs.lastBackupAt
                  ? new Date(prefs.lastBackupAt).toLocaleString(undefined, {
                      timeZone: 'America/New_York',
                    }) + ' ET'
                  : 'never'
              }`
            : 'Off — photos stay on this device only.'}
        </p>

        <button
          type="button"
          className="btn-primary"
          disabled={busy || !enabled}
          onClick={() => void runNow()}
        >
          {busy ? 'Backing up…' : 'Backup now'}
        </button>

        {flash ? (
          <p className="personal-flash" role="status">
            {flash}
          </p>
        ) : null}
      </div>
    </section>
  )
}
