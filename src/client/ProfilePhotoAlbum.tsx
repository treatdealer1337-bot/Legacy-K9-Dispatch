import { useEffect, useState } from 'react'
import type { PortalPet } from './portalApi'
import { speciesLabel } from './species'

const CYCLE_MS = 3800

export interface AlbumSlide {
  key: string
  name: string
  photoUrl: string | null
  caption: string
}

/** Build ordered slides from portal pets (photos preferred; initials fallback). */
export function albumSlidesFromPets(pets: PortalPet[]): AlbumSlide[] {
  if (!pets.length) return []
  const withPhotos = pets.filter((p) => Boolean(p.photo_url?.trim()))
  const source = withPhotos.length > 0 ? withPhotos : pets
  return source.map((pet) => ({
    key: pet.id,
    name: pet.name,
    photoUrl: pet.photo_url?.trim() || null,
    caption: `${pet.name} · ${speciesLabel(pet.species)}`,
  }))
}

interface ProfilePhotoAlbumProps {
  pets: PortalPet[]
  /** Compact circular avatar used as the logged-in profile picture */
  size?: 'hero' | 'inline'
}

export function ProfilePhotoAlbum({
  pets,
  size = 'hero',
}: ProfilePhotoAlbumProps) {
  const slides = albumSlidesFromPets(pets)
  const slideKey = slides.map((s) => `${s.key}:${s.photoUrl ?? ''}`).join('|')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    setIndex(0)
  }, [slideKey])

  useEffect(() => {
    if (slides.length <= 1) return
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % slides.length)
    }, CYCLE_MS)
    return () => window.clearInterval(id)
  }, [slides.length, slideKey])

  if (slides.length === 0) {
    return (
      <div
        className={`profile-album ${size} empty`}
        role="img"
        aria-label="No pet photos yet"
      >
        <span className="profile-album-fallback" aria-hidden>
          ?
        </span>
      </div>
    )
  }

  const current = slides[index] ?? slides[0]
  const label =
    slides.length > 1
      ? `Profile photos cycling through ${slides.length} pets. Showing ${current.name}.`
      : `Profile photo for ${current.name}`

  return (
    <div
      className={`profile-album ${size}`}
      role="img"
      aria-label={label}
    >
      {slides.map((slide, i) => {
        const on = i === index
        return (
          <figure
            key={slide.key}
            className={`profile-album-slide${on ? ' on' : ''}`}
            aria-hidden={!on}
          >
            {slide.photoUrl ? (
              <img src={slide.photoUrl} alt="" />
            ) : (
              <span className="profile-album-fallback" aria-hidden>
                {slide.name.slice(0, 1).toUpperCase()}
              </span>
            )}
          </figure>
        )
      })}
      {size === 'hero' && slides.length > 1 ? (
        <div className="profile-album-dots" aria-hidden>
          {slides.map((slide, i) => (
            <span
              key={slide.key}
              className={`dot${i === index ? ' on' : ''}`}
            />
          ))}
        </div>
      ) : null}
      {size === 'hero' ? (
        <p className="profile-album-caption">{current.caption}</p>
      ) : null}
    </div>
  )
}
