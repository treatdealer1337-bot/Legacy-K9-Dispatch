import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthScreen } from './AuthScreen'
import { ClientPhotoLibrary } from './ClientPhotoLibrary'
import { HomeScreen } from './HomeScreen'
import { InviteGateScreen } from './InviteGateScreen'
import { LibraryScreen } from './LibraryScreen'
import { MessagesScreen } from './MessagesScreen'
import { OnboardScreen } from './OnboardScreen'
import { fetchPortalHome, type PortalHome } from './portalApi'
import { isReferralSource } from './referralSource'
import {
  INVITE_STORAGE_KEY,
  readInviteFromLocation,
  redeemPortalInvite,
} from './portalInvites'
import { SittingIntakeScreen } from './SittingIntakeScreen'
import { clientSupabase } from './supabase'
import { WalkIntakeScreen } from './WalkIntakeScreen'
import { WaiverScreen } from './WaiverScreen'

type Gate =
  | 'boot'
  | 'auth'
  | 'invite'
  | 'onboard'
  | 'waiver'
  | 'home'
  | 'care-photos'
  | 'resources'
  | 'walk-intake'
  | 'sit-intake'
  | 'messages'
  | 'error'

export function ClientApp() {
  const [gate, setGate] = useState<Gate>('boot')
  const [session, setSession] = useState<Session | null>(null)
  const [home, setHome] = useState<PortalHome | null>(null)
  const [error, setError] = useState<string | null>(null)

  const routeFromHome = useCallback((next: PortalHome) => {
    setHome(next)
    // Treat missing `invited` as true so older RPCs before the migration still work.
    if (next.invited === false) {
      setGate('invite')
      return
    }
    if (!next.onboarded) {
      setGate('onboard')
      return
    }
    if (!next.waiverSigned || !next.waiver) {
      setGate('waiver')
      return
    }
    setGate('home')
  }, [])

  const refresh = useCallback(async () => {
    const next = await fetchPortalHome()
    routeFromHome(next)
  }, [routeFromHome])

  /** Refresh home data without forcing gate back to home (e.g. while on care photos). */
  const refreshHomeQuiet = useCallback(async () => {
    const next = await fetchPortalHome()
    setHome(next)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function boot(sess: Session | null) {
      if (cancelled) return
      setSession(sess)
      if (!sess) {
        setHome(null)
        setGate('auth')
        return
      }
      try {
        setError(null)
        const pending =
          readInviteFromLocation() ||
          window.localStorage.getItem(INVITE_STORAGE_KEY)?.trim() ||
          ''
        if (pending) {
          try {
            await redeemPortalInvite(pending)
            window.localStorage.removeItem(INVITE_STORAGE_KEY)
          } catch {
            // Leave invite gate to collect a valid code.
          }
        }
        const next = await fetchPortalHome()
        if (cancelled) return
        routeFromHome(next)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Could not open portal')
        setGate('error')
      }
    }

    void clientSupabase.auth.getSession().then(({ data }) => {
      void boot(data.session)
    })

    const { data: sub } = clientSupabase.auth.onAuthStateChange(
      (event, sess) => {
        // Skip token refreshes — avoid stomping in-flight onboarding for this tab
        // and never treats auth as a single global lock across clients.
        if (event === 'TOKEN_REFRESHED') return
        void boot(sess)
      },
    )

    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [routeFromHome])

  async function signOut() {
    // Local scope only so signing out here does not kick the same account
    // on another phone / browser that is mid-flow.
    await clientSupabase.auth.signOut({ scope: 'local' })
    setHome(null)
    setGate('auth')
  }

  return (
    <div className="client-app">
      {gate === 'boot' ? (
        <section className="portal-screen">
          <div className="portal-card soft">
            <p className="muted-center">Opening your portal…</p>
          </div>
        </section>
      ) : null}

      {gate === 'error' ? (
        <section className="portal-screen">
          <div className="portal-card">
            <p className="error" role="alert">
              {error}
            </p>
            <div className="actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  void refresh().catch((err) => {
                    setError(
                      err instanceof Error ? err.message : 'Still failing',
                    )
                  })
                }}
              >
                Try again
              </button>
              <button type="button" className="btn-ghost" onClick={() => void signOut()}>
                Sign out
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {gate === 'auth' ? (
        <AuthScreen
          onAuthed={() => {
            /* onAuthStateChange will route */
          }}
        />
      ) : null}

      {gate === 'invite' && session ? (
        <InviteGateScreen
          email={session.user.email ?? home?.client?.email ?? null}
          onRedeemed={() => {
            void refresh()
          }}
          onSignOut={() => void signOut()}
        />
      ) : null}

      {gate === 'onboard' && session ? (
        <OnboardScreen
          email={session.user.email ?? home?.client?.email ?? null}
          initial={
            home?.client
              ? {
                  fullName: home.client.full_name,
                  phone: home.client.phone ?? '',
                  addressLine1: home.client.address_line1 ?? '',
                  city: home.client.city ?? '',
                  state: home.client.state ?? 'MD',
                  postalCode: home.client.postal_code ?? '',
                  emergencyName: home.client.emergency_name ?? '',
                  emergencyPhone: home.client.emergency_phone ?? '',
                  vetName: home.client.vet_name ?? '',
                  vetPhone: home.client.vet_phone ?? '',
                  referralSource: (() => {
                    const raw = home.client.referral_source ?? ''
                    return isReferralSource(raw) ? raw : ''
                  })(),
                  referralDetail: home.client.referral_detail ?? '',
                }
              : null
          }
          onDone={() => {
            void refresh()
          }}
        />
      ) : null}

      {gate === 'waiver' && home?.waiver ? (
        <WaiverScreen
          waiver={home.waiver}
          onSigned={() => {
            void refresh()
          }}
          onBack={
            home.onboarded
              ? undefined
              : () => {
                  setGate('onboard')
                }
          }
        />
      ) : null}

      {gate === 'waiver' && !home?.waiver ? (
        <section className="portal-screen">
          <div className="portal-card">
            <p className="error" role="alert">
              No active care agreement is published yet. Staff need to seed a
              waiver version.
            </p>
            <div className="actions">
              <button type="button" className="btn-ghost" onClick={() => void refresh()}>
                Refresh
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {gate === 'home' && home ? (
        <HomeScreen
          home={home}
          email={session?.user.email ?? null}
          onRefresh={refresh}
          onSignOut={() => void signOut()}
          onNeedWaiver={() => setGate('waiver')}
          onEditProfile={() => setGate('onboard')}
          onOpenCarePhotos={() => setGate('care-photos')}
          onOpenResources={() => setGate('resources')}
          onWalkIntake={() => setGate('walk-intake')}
          onSittingIntake={() => setGate('sit-intake')}
          onOpenMessages={() => setGate('messages')}
        />
      ) : null}

      {gate === 'messages' ? (
        <MessagesScreen
          onBack={() => setGate('home')}
        />
      ) : null}

      {gate === 'care-photos' && home ? (
        <ClientPhotoLibrary
          pets={home.pets}
          onBack={() => setGate('home')}
          onPetsChanged={refreshHomeQuiet}
        />
      ) : null}

      {gate === 'resources' ? (
        <LibraryScreen onBack={() => setGate('home')} />
      ) : null}

      {gate === 'walk-intake' ? (
        <WalkIntakeScreen
          onBack={() => setGate('home')}
          onDone={() => {
            void refresh()
          }}
        />
      ) : null}

      {gate === 'sit-intake' ? (
        <SittingIntakeScreen
          onBack={() => setGate('home')}
          onDone={() => {
            void refresh()
          }}
        />
      ) : null}

      <p className="client-footer">
        <a href="/pricing.html">Services & pricing</a>
        {' · '}
        Staff dispatch board is separate and passcode-protected.{' '}
        <a href="/">Staff login</a>
      </p>
    </div>
  )
}
