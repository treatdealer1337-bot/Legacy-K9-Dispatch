import {
  BACKYARD_SCOOP_PRICE,
  EXTRA_ANIMAL,
  HOLIDAY_DAY,
  HOLIDAY_VISIT,
  HOUSE_SIT_NIGHT,
  NAIL_TRIM,
  PACK_HIKE,
  WALK_BASE,
  WALK_HOUR,
  formatMoney,
} from './pricing'
import {
  CAT_SITTING_SERVICE,
  DOG_SITTING_SERVICE,
  SITTING_FREQUENCY,
  WALK_SERVICE,
} from './services'

export function PricingPage() {
  const scoopPrice = formatMoney(BACKYARD_SCOOP_PRICE)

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
        <p className="brand-mark">Walks, hikes, and sitting</p>
        <h1>Care at your house, priced clearly.</h1>
        <p>
          Thirty-minute walks, hour-long walks, pack hikes, house sitting,
          nail trimmings, and backyard scooping. Your portal stays the place
          to sign in, onboard, and request care.
        </p>
        <div className="pricing-hero-actions">
          <a className="btn-primary pricing-cta" href="/client.html">
            Open client portal
          </a>
          <a className="btn-ghost solid pricing-cta" href="#pricing">
            See rates
          </a>
        </div>
      </section>

      <section className="pricing-section" id="services">
        <h2>What we offer</h2>
        <p className="section-lead">
          Walks and hikes stay simple. Dog sitting and cat sitting share the
          same visit frequencies. Nail trimmings and backyard scooping are
          standalone add-ons.
        </p>
        <div className="offer-grid">
          <article className="offer-card">
            <p className="service-kicker">Walks</p>
            <h3>{WALK_SERVICE.title}</h3>
            <p>{WALK_SERVICE.summary}</p>
            <p className="service-meta">{WALK_SERVICE.duration}</p>
            <p className="offer-price">{formatMoney(WALK_BASE)} first animal</p>
          </article>
          <article className="offer-card">
            <p className="service-kicker">Walks</p>
            <h3>Hour-long walk</h3>
            <p>
              A full hour with your dog when a 30-minute visit is not enough
              time.
            </p>
            <p className="service-meta">60 minutes</p>
            <p className="offer-price">{formatMoney(WALK_HOUR)}</p>
          </article>
          <article className="offer-card">
            <p className="service-kicker">Hikes</p>
            <h3>Pack hike</h3>
            <p>
              A longer outing with the pack. Ask through the portal if you
              want this instead of a neighborhood walk.
            </p>
            <p className="service-meta">Pack outing</p>
            <p className="offer-price">{formatMoney(PACK_HIKE)}</p>
          </article>
          <article className="offer-card sit-card">
            <p className="service-kicker sit">{DOG_SITTING_SERVICE.kicker}</p>
            <h3>{DOG_SITTING_SERVICE.title}</h3>
            <p>{DOG_SITTING_SERVICE.summary}</p>
            <p className="service-meta">{DOG_SITTING_SERVICE.duration}</p>
            <ul className="freq-preview">
              {([2, 3, 4] as const).map((n) => (
                <li key={n}>
                  <strong>{SITTING_FREQUENCY[n].label}</strong>
                  <span>{SITTING_FREQUENCY[n].cadence}</span>
                </li>
              ))}
            </ul>
            <p className="offer-price sit">
              {formatMoney(HOUSE_SIT_NIGHT)} / night
            </p>
          </article>
          <article className="offer-card sit-card">
            <p className="service-kicker sit">{CAT_SITTING_SERVICE.kicker}</p>
            <h3>{CAT_SITTING_SERVICE.title}</h3>
            <p>{CAT_SITTING_SERVICE.summary}</p>
            <p className="service-meta">{CAT_SITTING_SERVICE.duration}</p>
            <p className="offer-price sit">
              Same rates as dogs · {formatMoney(HOUSE_SIT_NIGHT)} / night
            </p>
          </article>
          <article className="offer-card">
            <p className="service-kicker">Add-on</p>
            <h3>Nail trimmings</h3>
            <p>
              A standalone nail trim. This is its own add-on, separate from
              walks and pet sitting.
            </p>
            <p className="service-meta">Standalone add-on</p>
            <p className="offer-price">{formatMoney(NAIL_TRIM)}</p>
          </article>
          <article className="offer-card">
            <p className="service-kicker">Add-on</p>
            <h3>Poop removal / backyard scooping</h3>
            <p>
              Not part of a walk. A separate scheduled visit to your property
              to scoop the backyard when you would rather not pick it up
              yourself.
            </p>
            <p className="service-meta">
              Bookable time slots, scheduled like walks
            </p>
            <p className="offer-price">{scoopPrice} flat per visit</p>
          </article>
        </div>
      </section>

      <section className="pricing-section" id="pricing">
        <h2>Pricing</h2>
        <p className="section-lead">
          The 30-minute walk rate applies any time we get in the car and go to
          a client’s house. Additional animals stack with no stated cap. Cats
          use the same rates as dogs. Hour-long walks and pack hikes are listed
          as their own rates.
        </p>
        <div className="price-table-wrap">
          <table className="price-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Price</th>
                <th scope="col">Notes</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">30-minute walk · first dog or cat</th>
                <td>{formatMoney(WALK_BASE)}</td>
                <td>Single animal. Includes the trip to your house.</td>
              </tr>
              <tr>
                <th scope="row">Each additional dog or cat</th>
                <td>+{formatMoney(EXTRA_ANIMAL)}</td>
                <td>
                  Stated for the house-visit walk. Added to the visit. No cap
                  stated.
                </td>
              </tr>
              <tr>
                <th scope="row">Hour-long walk</th>
                <td>{formatMoney(WALK_HOUR)}</td>
                <td>A 60-minute visit.</td>
              </tr>
              <tr>
                <th scope="row">Pack hike</th>
                <td>{formatMoney(PACK_HIKE)}</td>
                <td>A pack hike, priced on its own.</td>
              </tr>
              <tr>
                <th scope="row">Nail trimmings</th>
                <td>{formatMoney(NAIL_TRIM)}</td>
                <td>Standalone add-on. Not a walk or a pet sitting.</td>
              </tr>
              <tr>
                <th scope="row">Poop removal / backyard scooping</th>
                <td>{scoopPrice} / visit</td>
                <td>
                  Flat rate per visit. Separate scheduled visit. Not part of a
                  walk. Bookable time slots, like walks.
                </td>
              </tr>
              <tr className="sit-row">
                <th scope="row">House sitting</th>
                <td>{formatMoney(HOUSE_SIT_NIGHT)} / night</td>
                <td>Overnight care in your home.</td>
              </tr>
              <tr>
                <th scope="row">Holiday pet sitting</th>
                <td>+{formatMoney(HOLIDAY_DAY)} / day</td>
                <td>
                  Extra per holiday care day for pet sittings, not per visit.
                </td>
              </tr>
              <tr>
                <th scope="row">Holiday standalone visit</th>
                <td>+{formatMoney(HOLIDAY_VISIT)} / visit</td>
                <td>
                  Extra per holiday visit when the visit is not part of a pet
                  sitting.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="example-card">
          <h3>Example totals</h3>
          <ul>
            <li>
              One dog or cat, 30-minute walk:{' '}
              <strong>{formatMoney(WALK_BASE)}</strong>
            </li>
            <li>
              Two animals, 30-minute walk:{' '}
              <strong>{formatMoney(WALK_BASE + EXTRA_ANIMAL)}</strong>
            </li>
            <li>
              Three animals, 30-minute walk:{' '}
              <strong>
                {formatMoney(WALK_BASE + EXTRA_ANIMAL * 2)}
              </strong>
            </li>
            <li>
              Hour-long walk: <strong>{formatMoney(WALK_HOUR)}</strong>
            </li>
            <li>
              Pack hike: <strong>{formatMoney(PACK_HIKE)}</strong>
            </li>
            <li>
              Nail trimmings: <strong>{formatMoney(NAIL_TRIM)}</strong>
            </li>
            <li>
              Backyard scooping: <strong>{scoopPrice}</strong> flat per visit
            </li>
            <li>
              House sitting: <strong>{formatMoney(HOUSE_SIT_NIGHT)}</strong> per
              night
            </li>
            <li>
              Holiday pet sitting:{' '}
              <strong>+{formatMoney(HOLIDAY_DAY)}</strong> for that care day,
              even if there are multiple visits.
            </li>
            <li>
              Holiday standalone visit, one dog or cat 30-minute walk:{' '}
              <strong>
                {formatMoney(WALK_BASE + HOLIDAY_VISIT)}
              </strong>
            </li>
          </ul>
        </div>
      </section>

      <section className="pricing-section" id="faq">
        <h2>Good to know</h2>
        <dl className="faq-list">
          <div>
            <dt>Do cats cost the same as dogs?</dt>
            <dd>
              Yes for the stated walk rates: same 30-minute base and same
              additional-animal add-on.
            </dd>
          </div>
          <div>
            <dt>What do hour-long walks and pack hikes cost?</dt>
            <dd>
              An hour-long walk is {formatMoney(WALK_HOUR)}. A pack hike is{' '}
              {formatMoney(PACK_HIKE)}.
            </dd>
          </div>
          <div>
            <dt>Is backyard scooping part of a walk?</dt>
            <dd>
              No. It is a separate scheduled visit to scoop the backyard. It
              uses bookable time slots like walks. The price is {scoopPrice}{' '}
              flat per visit.
            </dd>
          </div>
          <div>
            <dt>What do nail trimmings cost?</dt>
            <dd>
              Nail trimmings are {formatMoney(NAIL_TRIM)} as a standalone
              add-on. They are not a walk or a pet sitting.
            </dd>
          </div>
          <div>
            <dt>What does house sitting cost?</dt>
            <dd>
              House sitting is {formatMoney(HOUSE_SIT_NIGHT)} per night.
            </dd>
          </div>
          <div>
            <dt>How do holiday rates work?</dt>
            <dd>
              Pet sittings add {formatMoney(HOLIDAY_DAY)} per holiday care
              day, not per visit. Standalone visits that are not pet sittings
              add {formatMoney(HOLIDAY_VISIT)} per holiday visit.
            </dd>
          </div>
          <div>
            <dt>Can I book instantly?</dt>
            <dd>
              Not yet. Requests go through the client portal for confirmation.
            </dd>
          </div>
          <div>
            <dt>Where do I sign in?</dt>
            <dd>
              The client portal is the other half of this site — services here,
              account and care there.
            </dd>
          </div>
        </dl>
      </section>

      <aside className="pricing-missing">
        <h2>Still to confirm</h2>
        <ul>
          <li>
            Whether the +{formatMoney(EXTRA_ANIMAL)} additional-animal rate
            also applies to hour-long walks and pack hikes
          </li>
          <li>Cancellation / late-cancel policy</li>
          <li>Exact service area and travel boundaries</li>
          <li>Which holidays count, and holiday hours</li>
          <li>Payment timing and accepted methods</li>
          <li>Pack-hike details: duration, group size, and pickup</li>
        </ul>
      </aside>

      <p className="client-footer">
        <a href="/client.html">Client portal</a>
        {' · '}
        Staff board is separate.{' '}
        <a href="/">Staff login</a>
      </p>
    </div>
  )
}
