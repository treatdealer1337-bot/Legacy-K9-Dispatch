import { useEffect, useState } from 'react'

export function SecretHeart() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => setOpen(false), 3200)
    return () => window.clearTimeout(timer)
  }, [open])

  return (
    <div className="secret-heart-root" aria-hidden={open ? undefined : true}>
      <button
        type="button"
        className="secret-heart-btn"
        aria-label="A little secret"
        title=""
        onClick={() => setOpen(true)}
      >
        <span className="secret-heart-glyph" aria-hidden="true">
          ♥
        </span>
      </button>

      {open ? (
        <div className="secret-heart-toast" role="status">
          <p className="secret-heart-message">I love you</p>
          <p className="secret-heart-sub">always · Chase</p>
          <span className="secret-heart-burst burst-a" aria-hidden="true">
            ♥
          </span>
          <span className="secret-heart-burst burst-b" aria-hidden="true">
            ♥
          </span>
          <span className="secret-heart-burst burst-c" aria-hidden="true">
            ♥
          </span>
        </div>
      ) : null}
    </div>
  )
}
