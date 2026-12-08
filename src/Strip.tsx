import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { formatCount, formatDate, language, t } from './i18n.ts'
import { useWide } from './MemoryItem.tsx'
import { type Place, type Strip as StripCounts, openYear, seek, usePlace, useStrip } from './memory.ts'

export type Direction = 'older' | 'newer'

// Older and newer: round arrows beside the photo on a wide screen, buttons in the strip's top row on a
// narrow one (where `children` is the count, between them).
export function Steps({ before, after, onStep, children }: { before: string | null; after: string | null; onStep: (direction: Direction) => void; children?: ReactNode }) {
  const arrow = (d: string) => <svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  return (
    <nav className="steps" aria-label={t.moveBetween}>
      <div>
        <button aria-label={t.olderMemory} disabled={!before} onClick={() => onStep('older')}>
          {arrow('M10 3 5 8l5 5')}
          <span>{t.older}</span>
        </button>
        {children}
        <button aria-label={t.newerMemory} disabled={!after} onClick={() => onStep('newer')}>
          <span>{t.newer}</span>
          {arrow('m6 3 5 5-5 5')}
        </button>
      </div>
    </nav>
  )
}

// The clock times of the database are shown as they are, whatever zone the reader is in.
const time = (at: string) => Date.parse(`${at}Z`)
const dateOf = (at: string) => formatDate(language, `${at}Z`, 'UTC')
const aYearFrom = (at: string, years: number) => {
  const moment = new Date(time(at))
  moment.setUTCFullYear(moment.getUTCFullYear() + years)
  return moment.toISOString().slice(0, 19)
}

// The timeline strip: bars for how many memories each slice of the archive holds, year labels, and a
// marker at the memory on show. A press or a drag on the track opens the memory nearest that date.
// Older, newer and the count are drawn whether or not the counts have come: a phone has no other way
// to step.
export function Strip({ shown, before, after, onStep, track }: { shown: string; before: string | null; after: string | null; onStep: (direction: Direction) => void; track: RefObject<HTMLDivElement | null> }) {
  const wide = useWide()
  const strip = useStrip()
  const place = usePlace(shown)
  const [dragging, setDragging] = useState(false)
  const told = useRef<string | null>(null)
  const [notice, setNotice] = useState('')
  const count = place && strip ? `${formatCount(language, place.position)} ${t.ofTotal(formatCount(language, strip.total))}` : ''

  // A screen reader hears the date and the count when the memory changes: not on the first load, and
  // after a drag or a run of steps only the last (the notice waits until the memory has stayed for
  // 300 ms). The count keeps two memories of one day apart.
  useEffect(() => {
    if (!place) return
    if (told.current === null) told.current = place.key
    if (dragging || told.current === place.key) return
    const timer = setTimeout(() => {
      told.current = place.key
      setNotice([t.nowShowing(dateOf(place.at)), count].filter(Boolean).join(', '))
    }, 300)
    return () => clearTimeout(timer)
  }, [place?.key, dragging]) // eslint-disable-line react-hooks/exhaustive-deps

  const counted = <p className="ts-count">{count}</p>
  return (
    <section className="ts" aria-label={t.timeline}>
      <div className="ts-top">{wide ? counted : <Steps before={before} after={after} onStep={onStep}>{counted}</Steps>}</div>
      {strip && <Track strip={strip} place={place} onStep={onStep} track={track} dragging={dragging} setDragging={setDragging} />}
      <p className="ts-live" role="status">{notice}</p>
    </section>
  )
}

function Track({ strip, place, onStep, track, dragging, setDragging }: { strip: StripCounts; place: Place | null; onStep: (direction: Direction) => void; track: RefObject<HTMLDivElement | null>; dragging: boolean; setDragging: (dragging: boolean) => void }) {
  // Where a finger went down, until it moves sideways or lifts: it may be scrolling the page instead.
  const finger = useRef<number | null>(null)
  const from = time(strip.from)
  const span = time(strip.to) - from
  const along = (at: string) => Math.min(1, Math.max(0, (time(at) - from) / span))
  const slices = strip.counts.length
  const most = Math.max(...strip.counts)
  const mark = place && along(place.at)
  const near = (i: number) => (mark === null ? 0 : Math.max(0, 1 - Math.abs(i - Math.floor(mark * slices)) / 8) * 100)
  const years = Object.entries(strip.years)
  const pointer = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
    return new Date(from + fraction * span).toISOString().slice(0, 19)
  }
  const keys = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    // A year away is the memory nearest that date; when that is the one on show, it is one step.
    const year = (years: number) => place && void seek(aYearFrom(place.at, years), false, place, () => onStep(years < 0 ? 'older' : 'newer'))
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') onStep('older')
    else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') onStep('newer')
    else if (event.key === 'Home') void seek(strip.first.at, false, place)
    else if (event.key === 'End') void seek(strip.last.at, false, place)
    else if (event.key === 'PageUp') year(-1)
    else if (event.key === 'PageDown') year(1)
    else return
    event.preventDefault()
  }

  return (
    <>
      <div className="ts-plot">
        <div className="ts-bars" role="img" aria-label={t.timelineBars}>
          {strip.counts.map((n, i) => <i key={i} data-count={n} style={{ '--h': n / most, '--i': i, '--near': near(i) } as CSSProperties} />)}
        </div>
        <div
          ref={track} className="ts-track" role="slider" tabIndex={0} aria-label={t.timeline} aria-valuemin={1} aria-valuemax={strip.total}
          aria-valuenow={place?.position} aria-valuetext={place ? dateOf(place.at) : undefined} onKeyDown={keys}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            if (event.pointerType === 'touch') return void (finger.current = event.clientX)
            setDragging(true)
            void seek(pointer(event), false, place)
          }}
          onPointerMove={(event) => {
            if (finger.current !== null) {
              if (Math.abs(event.clientX - finger.current) < 8) return
              finger.current = null
              setDragging(true)
            } else if (!dragging) return
            void seek(pointer(event), true, place)
          }}
          onPointerUp={(event) => {
            if (finger.current !== null) void seek(pointer(event), false, place)
            finger.current = null
            setDragging(false)
          }}
          onPointerCancel={() => {
            finger.current = null
            setDragging(false)
          }}
        >
          {mark !== null && <i className="ts-mark" style={{ left: `${mark * 100}%` }} />}
        </div>
      </div>
      {/* Each year's button is as wide as its stretch of the track, so two never overlap. */}
      <div className="ts-years">
        {years.map(([year, n], i) => (
          <button key={year} style={{ flexGrow: (years[i + 1] ? along(`${years[i + 1]![0]}-01-01T00:00:00`) : 1) - (i ? along(`${year}-01-01T00:00:00`) : 0) }} aria-label={`${year}, ${t.memoryCount(formatCount(language, n))}`} onClick={() => void openYear(year, place)}>
            <span>{year}</span>
          </button>
        ))}
      </div>
    </>
  )
}
