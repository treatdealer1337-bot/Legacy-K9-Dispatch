import { useMemo, useState } from 'react'
import { RATE_NOTE, rateLabel } from './pricing'
import {
  PORTAL_SERVICES,
  SERVICES_SELECTABLE,
  type PortalServiceId,
} from './services'
import {
  loadSelectedServices,
  portalUrlForSelection,
  saveSelectedServices,
  toggleSelectedService,
} from './serviceSelection'

export function PricingPage() {
  const [selected, setSelected] = useState<PortalServiceId[]>(() =>
    loadSelectedServices(),
  )

  const selectedSet = useMemo(() => new Set(selected), [selected])
  const portalHref = portalUrlForSelection(selected)

  function toggle(id: PortalServiceId) {
    if (!SERVICES_SELECTABLE) return
    setSelected((prev) => {
      const next = toggleSelectedService(prev, id)
      saveSelectedServices(next)
      return next
    })
  }

  return (
    <div className="pricing-page">
      <header className="pricing-nav">
        <p className="brand-mark">Legacy K9 Handling</p>
        <nav aria-label="Client pages">
          <a href="/pricing.html" aria-current="page">
            Services & pricing
          </a>
          <a href="/client.html">Client portal</a>
        </nav>
      </header>

      <section className="pricing-hero">
        <p className="brand-mark">Legacy K9 Handling</p>
        <h1>Services guide</h1>
        <p>
          Pick the care you want. Rates are custom for your household — we
          confirm them with you before visits count toward earnings.
        </p>
      </section>

      <section className="pricing-section" id="guide" aria-labelledby="guide-title">
        <div className="guide-head">
          <h2 id="guide-title">Choose services</h2>
          <p className="section-lead">
            Tap a row to select. Name, what it is, and your rate status —
            nothing invented as a public price list.
          </p>
        </div>

        <ul className="service-guide" role="list">
          {PORTAL_SERVICES.map((service) => {
            const checked = selectedSet.has(service.id)
            const rowId = `svc-${service.id}`
            return (
              <li key={service.id}>
                <label
                  className={`guide-row${checked ? ' is-selected' : ''}${
                    service.kind === 'sit' ? ' is-sit' : ''
                  }`}
                  htmlFor={rowId}
                >
                  <span className="guide-check">
                    <input
                      id={rowId}
                      type="checkbox"
                      checked={checked}
                      disabled={!SERVICES_SELECTABLE}
                      onChange={() => toggle(service.id)}
                    />
                  </span>
                  <span className="guide-body">
                    <span className="guide-kicker">{service.kicker}</span>
                    <span className="guide-title-row">
                      <strong className="guide-name">{service.title}</strong>
                      <span className="guide-price">{rateLabel(service.id)}</span>
                    </span>
                    <span className="guide-desc">{service.summary}</span>
                    <span className="guide-meta">{service.duration}</span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>

        <p className="rate-note">{RATE_NOTE}</p>
      </section>

      <section className="pricing-section" id="faq">
        <h2>Good to know</h2>
        <dl className="faq-list">
          <div>
            <dt>Why does every rate say Custom · TBD?</dt>
            <dd>
              Visit rates are set per client, not from a single public card.
              Handlers enter or override your amount before earnings totals
              use it.
            </dd>
          </div>
          <div>
            <dt>What is the difference between a drop-in and a scheduled walk?</dt>
            <dd>
              Drop-ins are short 30-minute house visits. Scheduled walks are
              planned neighborhood walks on your cadence — separate from
              drop-ins.
            </dd>
          </div>
          <div>
            <dt>Pet sitting vs overnight house sitting?</dt>
            <dd>
              Both include feeding and care notes. Pet sitting is visit-based
              across the day; overnight house sitting means someone stays the
              night in your home.
            </dd>
          </div>
          <div>
            <dt>What happens after I select services?</dt>
            <dd>
              Continue in the client portal to finish the matching intake
              (walk or pet-sitting) or send a request. Staff confirm before
              anything is locked in.
            </dd>
          </div>
        </dl>
      </section>

      <div className="pricing-sticky" role="region" aria-label="Selected services">
        <p>
          {selected.length === 0
            ? 'No services selected yet'
            : `${selected.length} selected`}
        </p>
        <a
          className={`btn-primary pricing-cta${
            selected.length === 0 ? ' is-muted' : ''
          }`}
          href={portalHref}
        >
          {selected.length === 0
            ? 'Open client portal'
            : 'Continue with selection'}
        </a>
      </div>

      <p className="client-footer">
        <a href="/client.html">Client portal</a>
        {' · '}
        Staff board is separate.{' '}
        <a href="/">Staff login</a>
      </p>
    </div>
  )
}
