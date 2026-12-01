import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ConstellationFlight, reduceFlightMotion } from './ConstellationFlight.tsx'
import { formatDate, language, t } from './i18n.ts'
import { follow, memoryPath, restoredConstellationItem, timelinePath } from './route.ts'
import { supabase } from './supabase.ts'
import './styles/constellation.css'

type Entry = { memory: string; item: string; at: string; date: string; timezone: string; chat: string; by: string }
type Photo = Entry & { kind: 'photo'; path: string }
type Quote = Entry & { kind: 'quote'; text: string }
type PhotoPreview = Photo & { url: string }
type Preview = PhotoPreview | Quote
type Home = { featured: PhotoPreview | null; stars: Preview[] }

async function readHome(): Promise<Home | 'failed' | null> {
  const result = await supabase.rpc('constellation_home')
  if (result.error) return 'failed'
  if (result.data === null) return null
  const { featured, stars } = result.data as { featured: Photo | null; stars: (Photo | Quote)[] }
  const paths = [...new Set([featured, ...stars].flatMap((item) => item?.kind === 'photo' ? [item.path] : []))]
  const signed = paths.length ? await supabase.storage.from('photos').createSignedUrls(paths, 3600) : null
  const urls = new Map(signed?.data?.map(({ path, signedUrl }) => [path, signedUrl]))
  const sign = (photo: Photo): PhotoPreview | null => {
    const url = urls.get(photo.path)
    return url ? { ...photo, url } : null
  }
  const previews = stars.map((star) => star.kind === 'photo' ? sign(star) : star).filter((star) => star !== null)
  return signed?.error && !previews.length ? 'failed' : { featured: featured && sign(featured), stars: previews }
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
  const load = useCallback(async (item?: string, trigger?: HTMLButtonElement, arriving = false) => {
    const current = ++generation.current
    const home = await readHome().catch(() => 'failed' as const)
    if (generation.current !== current) return
    if (home === null) return onSessionLost()
    const destination = typeof home === 'object' ? home.stars.findIndex((star) => starId(star) === item) : -1
    const available = destination !== -1
    if (!available && document.activeElement === trigger) archive.current?.focus()
    setState(home)
    if (arriving) setFlight((trip) => trip && { ...trip, revealed: true })
    else setSelected(available ? item : undefined)
    if (available && trigger && !reduceFlightMotion()) setFlight({ destination })
    return true
  }, [onSessionLost])

  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])
  useEffect(() => {
    void load(restored)
    return () => { generation.current++ }
  }, [load, restored])

  const home = typeof state === 'object' ? state : null
  const chosen = home?.stars.find((star) => starId(star) === selected)
  const preview = (!flight || flight.revealed ? chosen : undefined) ?? home?.featured ?? home?.stars.find((star) => star.kind === 'photo')
  const revealFlight = useCallback(() => load(selected, undefined, true), [load, selected])
  const finishFlight = useCallback((unverified?: boolean) => {
    generation.current++
    if (unverified) setState('failed')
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
    if (item === selected && document.activeElement === selectedStar.current) archive.current?.focus()
    setState((current) => typeof current === 'object' ? {
      featured: current.featured && starId(current.featured) === item ? null : current.featured,
      stars: current.stars.filter((star) => starId(star) !== item),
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
            onClick={follow(path, { path: '/', photo: preview.kind === 'photo' ? preview.item : undefined }, {
              constellationItem: preview === chosen ? starId(preview) : null,
              jump: preview.kind === 'quote' ? { id: preview.item, kind: 'message', query: '' } : undefined,
            })}>
            <PreviewContents preview={preview} onUnavailable={unavailable} openAction />
          </a>
        )}
        <p className={preview ? 'constellation-announcement' : 'constellation-empty'} role="status">
          {preview ? !flight && preview === chosen && `${starLabel(chosen)} · ${starDate(chosen)}${chosen.kind === 'quote' ? `: ${chosen.text}` : ''}`
            : state === 'loading' ? t.loading : state === 'failed' ? t.failedTitle : t.constellationEmpty}
        </p>
        {!!home?.stars.length && (
          <div className="constellation-stars" role="group" aria-label={t.constellationStars}>
            {home.stars.map((star, index) => {
              const date = starDate(star)
              const id = starId(star)
              const active = selected === id
              return (
                <button key={id} type="button" className="constellation-star" ref={active ? selectedStar : undefined}
                  aria-label={`${t.constellationStar(String(index + 1))} · ${starLabel(star)} · ${date}`}
                  aria-pressed={active} onClick={(event) => void load(id, event.currentTarget)}>
                  <span aria-hidden="true">✦</span>
                  <span>{star.kind === 'quote' ? starLabel(star) : <span lang="tr">{star.by}</span>}<time dateTime={star.date}>{date}</time></span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      {flight && (
        <ConstellationFlight destination={flight.destination} onFinish={finishFlight} onReveal={revealFlight}>
          {flight.revealed && chosen && <div className="constellation-cover">
            <PreviewContents preview={chosen} onUnavailable={(item) => { finishFlight(); unavailable(item) }} />
          </div>}
        </ConstellationFlight>
      )}
    </section>
  )
}

function PreviewContents({ preview, onUnavailable, openAction }: { preview: Preview; onUnavailable: (item: string) => void; openAction?: boolean }) {
  return (
    <>
      {preview.kind === 'photo' ? (
        <img key={preview.url} src={preview.url} alt={t.photoBy(preview.by)} onError={() => onUnavailable(starId(preview))} />
      ) : (
        <figure className="constellation-quote" lang="tr">
          <blockquote dir="auto">{preview.text}</blockquote>
          <figcaption>{preview.by}</figcaption>
        </figure>
      )}
      <div className="constellation-caption">
        <div><time dateTime={preview.at}>{formatDate(language, preview.at, preview.timezone)}</time><strong lang="tr">{preview.chat}</strong></div>
        {openAction && <span className="constellation-open">{t.openMemory} <span aria-hidden="true">↗</span></span>}
      </div>
    </>
  )
}

const starId = (star: Preview) => `${star.kind}:${star.item}`
const starDate = (star: Preview) => formatDate(language, star.date, star.timezone, true)
const starLabel = (star: Preview) => star.kind === 'photo' ? t.photoBy(star.by) : t.constellationQuote(star.by)
