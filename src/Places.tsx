import { Component, type ReactNode, Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { LocatedPhoto } from './Atlas.tsx'
import { t } from './i18n.ts'
import { open, taken } from './memory.ts'
import { usePopup } from './popup.ts'
import { Retry } from './Retry.tsx'
import { showLayer, useLayer } from './route.ts'
import { supabase } from './supabase.ts'
import './styles/places.css'

// The map's code, its land shapes and its data load when first needed, after the stage is on show (one chunk, Atlas.tsx).
const Mini = lazy(() => import('./Atlas.tsx').then((module) => ({ default: module.Mini })))
const Content = lazy(() => import('./Atlas.tsx').then((module) => ({ default: module.Content })))

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export function Unavailable({ onClose, retry }: { onClose: () => void; retry?: () => void }) {
  return <div className="places-failed" role="alert">
    <p>{t.globeUnavailable}</p>
    {retry && <Retry onClick={retry} />}
    <button className="btn" onClick={onClose}>{t.placesBack}</button>
  </div>
}

// The small globe beside the date. It turns to where the photo on show was taken (else the first located photo of its
// memory) and lights its marker; a memory without a location lights none. Pressing it opens Places (one Back step).
export function SmallGlobe({ memoryKey, photo }: { memoryKey: string; photo: string }) {
  const [rows, setRows] = useState(() => taken.get(memoryKey))
  // Asked once per memory, and only for one that stays on show: a drag along the strip passes many.
  useEffect(() => {
    if (rows) return
    const abort = new AbortController()
    const wait = setTimeout(async () => {
      const { data } = await supabase.from('located_photos').select('message_id, latitude, longitude').eq('memory_key', memoryKey).abortSignal(abort.signal)
      if (!data || abort.signal.aborted) return
      taken.set(memoryKey, data)
      setRows(data)
    }, 200)
    return () => { clearTimeout(wait); abort.abort() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const here = rows?.find((row) => row.message_id === photo) ?? rows?.[0]
  const blank = <i className="globe-blank" />
  return <button className="globe-mini" aria-label={here ? t.placesHere : t.placesOpen} aria-haspopup="dialog" aria-expanded={useLayer() === 'places'} onClick={() => showLayer('places')}>
    <Boundary fallback={blank}>
      <Suspense fallback={blank}><Mini at={here ? [here.longitude, here.latitude] : rows && null} /></Suspense>
    </Boundary>
  </button>
}

// Places: the full globe over the stage (a sheet on a narrow window), one history entry. A photo chosen there leaves
// through the Back step and then opens its memory on the stage, with that photo on show.
export function Places({ onSessionLost }: { onSessionLost: () => void }) {
  const dialog = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const back = () => history.back()
  usePopup(true, dialog, close, back, '.globe-mini')
  const choose = (photo: LocatedPhoto) => {
    addEventListener('popstate', () => open(photo.memory_key, { photo: photo.message_id }, undefined, ''), { once: true })
    history.back()
  }
  return <>
    <div className="scrim" onClick={back} />
    <div ref={dialog} className="places" role="dialog" aria-modal="true" aria-label={t.placesTitle}>
      <div className="places-head">
        <h2>{t.placesTitle}</h2>
        <button ref={close} aria-label={t.close} onClick={back}>×</button>
      </div>
      <Boundary fallback={<Unavailable onClose={back} />}>
        <Suspense fallback={<div aria-busy="true" aria-label={t.loading} />}>
          <Content onChoose={choose} onClose={back} onSessionLost={onSessionLost} />
        </Suspense>
      </Boundary>
    </div>
  </>
}
