import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ConstellationFlight, reduceFlightMotion } from './ConstellationFlight.tsx'
import { formatDate, language, t } from './i18n.ts'
import { follow, memoryPath, restoredConstellationItem, timelinePath } from './route.ts'
import { supabase } from './supabase.ts'
import './styles/constellation.css'

type Photo = { kind: 'photo'; memory: string; item: string; at: string; date: string; timezone: string; chat: string; by: string; path: string }
type PhotoPreview = Photo & { url: string }
type Home = { featured: PhotoPreview | null; stars: PhotoPreview[] }

async function readHome(): Promise<Home | 'failed' | null> {
  const result = await supabase.rpc('constellation_home')
  if (result.error) return 'failed'
  if (result.data === null) return null
  const { featured, stars } = result.data as { featured: Photo | null; stars: Photo[] }
  const paths = [...new Set([featured, ...stars].flatMap((photo) => photo ? [photo.path] : []))]
  if (paths.length === 0) return { featured: null, stars: [] }
  const { data, error } = await supabase.storage.from('photos').createSignedUrls(paths, 3600)
  if (error) return 'failed'
  const urls = new Map(data.map(({ path, signedUrl }) => [path, signedUrl]))
  const sign = (photo: Photo): PhotoPreview | null => {
    const url = urls.get(photo.path)
    return url ? { ...photo, url } : null
  }
  return { featured: featured && sign(featured), stars: stars.map(sign).filter((photo) => photo !== null) }
}

export function Constellation({ onSessionLost }: { onSessionLost: () => void }) {
  const [restored] = useState(restoredConstellationItem)
  const [selected, setSelected] = useState(restored)
  const [state, setState] = useState<Home | 'loading' | 'failed'>('loading')
  const [flight, setFlight] = useState<{ destination: number; revealed?: boolean }>()
  const generation = useRef(0)
  const restoreFocus = useRef(Boolean(restored))
  const selectedStar = useRef<HTMLButtonElement>(null)
  const archive = useRef<HTMLAnchorElement>(null)
  const load = useCallback(async (item?: string, trigger?: HTMLButtonElement) => {
    const current = ++generation.current
    const home = await readHome()
    if (generation.current !== current) return
    if (home === null) return onSessionLost()
    const destination = typeof home === 'object' ? home.stars.findIndex((star) => star.item === item) : -1
    const available = destination !== -1
    if (!available && document.activeElement === trigger) archive.current?.focus()
    setState(home)
    setSelected(available ? item : undefined)
    if (available && trigger && !reduceFlightMotion()) setFlight({ destination })
  }, [onSessionLost])

  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])
  useEffect(() => {
    void load(restored)
    return () => { generation.current++ }
  }, [load, restored])

  const home = typeof state === 'object' ? state : null
  const chosen = home?.stars.find((star) => star.item === selected)
  const preview = (!flight || flight.revealed ? chosen : undefined) ?? home?.featured ?? home?.stars[0]
  const revealFlight = useCallback(() => setFlight((current) => current && { ...current, revealed: true }), [])
  const finishFlight = useCallback(() => {
    setFlight(undefined)
    requestAnimationFrame(() => (selectedStar.current ?? archive.current)?.focus())
  }, [])
  useLayoutEffect(() => {
    if (!restoreFocus.current || state === 'loading') return
    restoreFocus.current = false
    const control = selectedStar.current ?? archive.current
    control?.focus()
  }, [state])

  const unavailable = (item: string) => {
    if (item === chosen?.item && document.activeElement === selectedStar.current) archive.current?.focus()
    setState((current) => typeof current === 'object' ? {
      featured: current.featured?.item === item ? null : current.featured,
      stars: current.stars.filter((star) => star.item !== item),
    } : current)
  }
  const path = preview ? memoryPath(preview.memory) : ''
  return (
    <section className="constellation">
      <div className="constellation-heading">
        <h1>{t.constellationFirst}{' '}<em>{t.constellationSecond}</em></h1>
        <a ref={archive} className="btn constellation-archive" href={timelinePath} onClick={follow(timelinePath)}>
          {t.allMemories} <span aria-hidden="true">↗</span>
        </a>
      </div>
      <div className="constellation-stage">
        {preview && (
          <a className="constellation-cover" href={path} aria-label={t.openMemory}
            onClick={follow(path, { path: '/', photo: preview.item }, { constellationItem: chosen?.item ?? null })}>
            <img key={preview.url} src={preview.url} alt={t.photoBy(preview.by)} onError={() => unavailable(preview.item)} />
            <div className="constellation-caption">
              <div><time dateTime={preview.at}>{formatDate(language, preview.at, preview.timezone)}</time><strong>{preview.chat}</strong></div>
              <span className="constellation-open">{t.openMemory} <span aria-hidden="true">↗</span></span>
            </div>
          </a>
        )}
        <p className={preview ? 'constellation-announcement' : 'constellation-empty'} role="status">
          {preview ? chosen && `${t.photoBy(chosen.by)} · ${starDate(chosen)}`
            : state === 'loading' ? t.loading : state === 'failed' ? t.failedTitle : t.constellationEmpty}
        </p>
        {!!home?.stars.length && (
          <div className="constellation-stars" role="group" aria-label={t.constellationStars}>
            {home.stars.map((star, index) => {
              const date = starDate(star)
              const active = chosen?.item === star.item
              return (
                <button key={star.item} type="button" className="constellation-star" ref={active ? selectedStar : undefined}
                  aria-label={`${t.constellationStar(String(index + 1))} · ${t.photoBy(star.by)} · ${date}`}
                  aria-pressed={active} onClick={(event) => void load(star.item, event.currentTarget)}>
                  <span aria-hidden="true">✦</span>
                  <span>{star.by}<time dateTime={star.date}>{date}</time></span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      {flight && chosen && (
        <ConstellationFlight destination={flight.destination} onFinish={finishFlight} onReveal={revealFlight}>
          <div className="constellation-cover">
            <img src={chosen.url} alt={t.photoBy(chosen.by)} onError={() => { finishFlight(); unavailable(chosen.item) }} />
            <div className="constellation-caption">
              <div><time dateTime={chosen.at}>{formatDate(language, chosen.at, chosen.timezone)}</time><strong>{chosen.chat}</strong></div>
            </div>
          </div>
        </ConstellationFlight>
      )}
    </section>
  )
}

const starDate = (photo: Photo) => formatDate(language, photo.date, photo.timezone, true)
