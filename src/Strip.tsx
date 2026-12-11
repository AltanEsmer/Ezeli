import { type CSSProperties, Fragment, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { formatCount, formatDate, formatMonth, language, monthName, t } from './i18n.ts'
import { useWide, useWidth } from './photos.tsx'
import { type Dot, type Place, type Strip as StripCounts, chooseScope, movedTo, open, seek, setLevel, showLevel, useKept, usePeople, usePlace, useSources, useStrip } from './memory.ts'
import { KEPT, badLevel, showLayer, useLayer, useLevel, useScope } from './route.ts'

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
// One label away: a year at all years, a month in a year, a day in a month.
const labelAway = (at: string, level: string, n: number) => {
  const moment = new Date(time(at))
  if (!level) moment.setUTCFullYear(moment.getUTCFullYear() + n)
  else if (level.length === 4) {
    // The same day of the next month, or its last day: 31 January is not followed by 3 March.
    const day = moment.getUTCDate()
    moment.setUTCMonth(moment.getUTCMonth() + n, 1)
    moment.setUTCDate(Math.min(day, new Date(Date.UTC(moment.getUTCFullYear(), moment.getUTCMonth() + 1, 0)).getUTCDate()))
  } else moment.setUTCDate(moment.getUTCDate() + n)
  return moment.toISOString().slice(0, 19)
}
const PEEK = 'ts-peek'
type Peek = { dot: Dot; left: number; width: number }

// The timeline strip: bars for how many memories of the scope each slice of the stretch on show holds,
// labels, and a marker at the memory on show. The scope is everyone or one person (`of`, in the address)
// and the stretch is all years, a year or a month (the level, in the address). A press or a drag on
// the track opens the memory nearest that date; with 80 memories or fewer on show each also has a dot. Older, newer and the count are drawn whether or not the counts
// have come: a phone has no other way to step.
export function Strip({ shown, busy, before, after, onStep, track, playing, onPlay, asking, onAsk }: { shown: string; busy: boolean; before: string | null; after: string | null; onStep: (direction: Direction) => void; track: RefObject<HTMLDivElement | null>; playing: boolean; onPlay: () => void; asking: boolean; onAsk: () => void }) {
  const wide = useWide()
  const level = useLevel()
  const scope = useScope()
  const all = useStrip('', shown, scope)
  // The track stays, with the focus it may have, while the counts of another level or scope are on their
  // way; nothing counted for the last one is drawn meanwhile (`stale`).
  const fresh = useStrip(level, shown, scope)
  const last = useRef<{ strip: StripCounts; level: string } | null>(null)
  if (fresh) last.current = { strip: fresh, level }
  const on = last.current
  const place = usePlace(shown, scope)
  const [dragging, setDragging] = useState(false)
  const told = useRef<string | null>(null)
  const [notice, setNotice] = useState('')
  // The line that says there is nothing kept yet: heard at once, seen until the next action or 5 seconds.
  const [nothing, setNothing] = useState(false)
  useEffect(() => {
    if (!nothing) return
    const stop = () => { setNothing(false); setNotice('') }
    const timer = setTimeout(stop, 5000)
    addEventListener('pointerdown', stop, true)
    addEventListener('keydown', stop, true)
    return () => {
      clearTimeout(timer)
      removeEventListener('pointerdown', stop, true)
      removeEventListener('keydown', stop, true)
    }
  }, [nothing])
  // A memory let go inside the Kept scope stays on show: it counts as the kept memory before it.
  const unkept = useKept(shown) === false
  const letGo = scope === KEPT && unkept
  const count = place && all ? `${formatCount(language, Math.max(1, place.position - (letGo ? 1 : 0)))} ${t.ofTotal(formatCount(language, all.total))}` : ''

  // A level that is not a year or a month goes. So does one that does not hold the memory, unless a
  // step or a key just left its stretch: then the strip follows the memory to the next one.
  // (Not while the next memory loads: the one on show is still the last one.)
  useEffect(() => {
    if (busy) return
    if (badLevel()) return setLevel('')
    if (!level || !place || place.key !== shown || place.at.startsWith(level)) return
    setLevel(movedTo(shown) ? place.at.slice(0, level.length) : '')
  }, [level, place, shown, busy])

  // A screen reader hears the new level. A press on a label or on the way back takes its button away,
  // so the focus goes to the track first.
  const levelNow = useRef(level)
  useEffect(() => {
    if (levelNow.current === level) return
    levelNow.current = level
    setNotice(level.length === 7 ? formatMonth(language, level) : level || t.allYears)
  }, [level])
  const pick = (next: string) => {
    track.current?.focus()
    void showLevel(next, shown)
  }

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
  // Play and pause: a button that shows whether the memories are walking forward.
  const play = (
    <button className="ts-play" aria-pressed={playing} aria-label={t.play} onClick={onPlay}>
      <svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={playing ? 'M5.5 3v10M10.5 3v10' : 'M5 3.5v9l7.5-4.5z'} /></svg>
    </button>
  )
  const crumbs = level && <Crumbs level={level} onPick={pick} />
  const whose = <Scope scope={scope} shown={shown} onNothing={() => { setNotice(`${t.nothingKeptTitle}. ${t.keepHow}`); setNothing(true) }} />
  // Ask Ezeli: at the left of the top row, or of the scope row on a narrow screen.
  const ask = (
    <button className="ts-ask" aria-haspopup="dialog" aria-expanded={asking} onClick={(event) => { event.currentTarget.focus(); onAsk() }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0c.5 4.200 3.800 7.500 8 8-4.200.500-7.500 3.800-8 8-.5-4.200-3.800-7.500-8-8 4.200-.500 7.500-3.800 8-8z" /></svg>
      {t.askEzeli}
    </button>
  )
  // Add memory: at the right of the top row, or of the scope row on a narrow screen.
  const add = (
    <button className="ts-add" aria-haspopup="dialog" aria-expanded={useLayer() === 'add'} aria-label={t.addMemory} onClick={() => (history.state?.layer === 'add' ? history.back() : showLayer('add'))}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M8 2.500v11M2.500 8h11" /></svg>
      <span>{t.addMemory}</span>
    </button>
  )
  return (
    <section className="ts" aria-label={t.timeline}>
      {!wide && <div className="ts-lead">{ask}{whose}{add}</div>}
      <div className="ts-top">{wide ? <>{ask}{whose}{crumbs}{play}{counted}{add}</> : <Steps before={before} after={after} onStep={onStep}>{play}{counted}</Steps>}</div>
      {!wide && crumbs}
      {on && <Track strip={on.strip} level={on.level} stale={!fresh} onPick={pick} shown={shown} place={place} onStep={onStep} track={track} dragging={dragging} setDragging={setDragging} />}
      {nothing && <p className="ts-nothing" aria-hidden="true">{t.nothingKeptTitle}. {t.keepHow}</p>}
      <p className="ts-live" role="status">{notice}</p>
    </section>
  )
}

// Whose memories: Everyone and one button for each person, the chosen one pressed. Wide: in the top
// row, where the mouse wheel scrolls the names that do not fit. Narrow: a row of its own that scrolls
// sideways. The chosen one is kept in view. The last button is the friend's kept memories: with none
// kept it changes nothing and says so (`onNothing`).
function Scope({ scope, shown, onNothing }: { scope: string; shown: string; onNothing: () => void }) {
  const people = usePeople()
  const row = useRef<HTMLDivElement>(null)
  // Also when the row changes its width: the count beside it comes and goes while a scope loads.
  useEffect(() => {
    const sized = new ResizeObserver(() => {
      const chosen = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (row.current && chosen && (chosen.offsetLeft < row.current.scrollLeft || chosen.offsetLeft + chosen.offsetWidth > row.current.scrollLeft + row.current.clientWidth)) row.current.scrollLeft = chosen.offsetLeft - 16
    })
    if (row.current) sized.observe(row.current)
    return () => sized.disconnect()
  }, [scope, people.length])
  return (
    <div ref={row} role="group" className="ts-scope" aria-label={t.scope} onWheel={(event) => { event.currentTarget.scrollLeft += event.deltaY }}>
      <button aria-pressed={!scope} onClick={() => void chooseScope('', shown)}>{t.everyone}</button>
      {people.map((person) => <button key={person.id} lang="tr" aria-pressed={person.id === scope} onClick={() => void chooseScope(person.id, shown)}>{person.name}</button>)}
      <button aria-pressed={scope === KEPT} onClick={() => void chooseScope(KEPT, shown).then((none) => none && onNothing())}>{t.keptScope}</button>
    </div>
  )
}

// The way back: each earlier level is a button, the last one is plain text.
function Crumbs({ level, onPick }: { level: string; onPick: (level: string) => void }) {
  const parts = [{ level: '', name: t.allYears }, { level: level.slice(0, 4), name: level.slice(0, 4) }, ...(level.length === 7 ? [{ level, name: monthName(language, level) }] : [])]
  return (
    <nav className="ts-crumbs" aria-label={t.timelineLevel}>
      {parts.map((part, i) => i === parts.length - 1
        ? <span key={part.level} aria-current="location">{part.name}</span>
        : <Fragment key={part.level}><button onClick={() => onPick(part.level)}>{part.name}</button><span aria-hidden="true">/</span></Fragment>)}
    </nav>
  )
}

function Track({ strip, level, stale, onPick, shown, place, onStep, track, dragging, setDragging }: { strip: StripCounts; level: string; stale: boolean; onPick: (level: string) => void; shown: string; place: Place | null; onStep: (direction: Direction) => void; track: RefObject<HTMLDivElement | null>; dragging: boolean; setDragging: (dragging: boolean) => void }) {
  // Where a finger went down, until it moves sideways or lifts: it may be scrolling the page instead.
  const finger = useRef<number | null>(null)
  const [peek, setPeek] = useState<Peek | null>(null)
  const from = time(strip.from)
  const span = time(strip.to) - from
  const along = (at: string) => Math.min(1, Math.max(0, (time(at) - from) / span))
  const slices = strip.counts.length
  const most = Math.max(...strip.counts, 1)
  const mark = place && place.at.startsWith(level) ? along(place.at) : null
  const near = (i: number) => (mark === null ? 0 : Math.max(0, 1 - Math.abs(i - Math.floor(mark * slices)) / 8) * 100)
  const pointer = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
    return new Date(from + fraction * span).toISOString().slice(0, 19)
  }
  const keys = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (stale && !event.key.startsWith('Arrow'))) return
    // A label away is the memory nearest that date in the whole archive (the strip follows it);
    // when that is the one on show, it is one step.
    const label = (n: number) => place && void seek(labelAway(place.at, level, n), false, place, '', () => onStep(n < 0 ? 'older' : 'newer'))
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') onStep('older')
    else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') onStep('newer')
    else if (event.key === 'Home') void seek(strip.first.at, false, place, level)
    else if (event.key === 'End') void seek(strip.last.at, false, place, level)
    else if (event.key === 'PageUp') label(-1)
    else if (event.key === 'PageDown') label(1)
    else return
    event.preventDefault()
  }

  // The preview of a dot, kept inside the window whatever side the dot is on.
  const show = (dot: Dot, element: HTMLElement) => {
    const box = element.getBoundingClientRect()
    const edge = element.closest('.ts')!.getBoundingClientRect()
    const width = Math.min(240, innerWidth - 16)
    setPeek({ dot, width, left: Math.min(Math.max(box.left + box.width / 2 - width / 2, 8), innerWidth - width - 8) - edge.left })
  }
  useEffect(() => {
    setPeek(null)
    const escape = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && setPeek(null)
    addEventListener('keydown', escape)
    return () => removeEventListener('keydown', escape)
  }, [level])
  const link = peek?.dot.photo ? strip.links?.get(peek.dot.photo) : undefined
  // The memories the answer on show used: a ring at each date, below the bars (kept marks are above them).
  const sources = useSources().filter((at) => time(at) >= from && time(at) < time(strip.to))

  return (
    <>
      <div className={strip.memories ? 'ts-plot ts-dots' : strip.marks ? 'ts-plot ts-marked' : 'ts-plot'} style={{ '--n': strip.memories?.length } as CSSProperties}>
        <div className="ts-bars" role="img" aria-label={t.timelineBars}>
          {!stale && strip.counts.map((n, i) => <i key={i} data-count={n} style={{ '--h': n / most, '--i': i, '--near': near(i) } as CSSProperties} />)}
        </div>
        {/* The friend's kept memories of a stretch with no dots: a small mark above the bars at each date. */}
        {!stale && strip.marks?.map((at, i) => <i key={i} className="ts-kept" data-mark style={{ left: `${along(at) * 100}%` }} />)}
        {!stale && sources.map((at, i) => <i key={i} className="ts-src" data-source style={{ left: `${along(at) * 100}%` }} />)}
        <div
          ref={track} className="ts-track" role="slider" tabIndex={0} aria-label={t.timeline} aria-valuemin={1} aria-valuemax={strip.total}
          aria-valuenow={place?.position} aria-valuetext={place ? dateOf(place.at) : undefined} onKeyDown={keys}
          onPointerDown={(event) => {
            if (event.button !== 0 || stale) return
            event.currentTarget.setPointerCapture(event.pointerId)
            if (event.pointerType === 'touch') return void (finger.current = event.clientX)
            setDragging(true)
            void seek(pointer(event), false, place, level)
          }}
          onPointerMove={(event) => {
            if (finger.current !== null) {
              if (Math.abs(event.clientX - finger.current) < 8) return
              finger.current = null
              setDragging(true)
            } else if (!dragging) return
            void seek(pointer(event), true, place, level)
          }}
          onPointerUp={(event) => {
            if (finger.current !== null) void seek(pointer(event), false, place, level)
            finger.current = null
            setDragging(false)
          }}
          onPointerCancel={() => {
            finger.current = null
            setDragging(false)
          }}
        >
          {mark !== null && !stale && <i className="ts-mark" style={{ left: `${mark * 100}%` }} />}
        </div>
        {/* A dot lies above the track at its date. Dots at one place lie on each other; Tab reaches each. */}
        {!stale && strip.memories?.map((dot) => (
          <button
            key={dot.key} className="ts-dot" style={{ left: `${along(dot.at) * 100}%` }} aria-current={dot.key === shown ? 'true' : undefined} data-kept={dot.kept || undefined}
            aria-label={[dateOf(dot.at), dot.place, dot.line, dot.kept && t.kept.toLowerCase()].filter(Boolean).join(', ')} aria-describedby={peek?.dot.key === dot.key ? PEEK : undefined}
            onClick={() => dot.key !== shown && open(dot.key, { direction: place && dot.at < place.at ? 'older' : 'newer' })}
            onPointerEnter={(event) => event.pointerType !== 'touch' && show(dot, event.currentTarget)} onPointerLeave={() => setPeek(null)}
            onFocus={(event) => event.currentTarget.matches(':focus-visible') && show(dot, event.currentTarget)} onBlur={() => setPeek(null)}
          />
        ))}
      </div>
      {!stale && <Labels strip={strip} level={level} along={along} onPick={onPick} />}
      {peek && (
        <div id={PEEK} role="tooltip" className="ts-peek" style={{ left: peek.left, width: peek.width }}>
          {link && <img src={link} alt="" />}
          <div>
            <p>{dateOf(peek.dot.at)}</p>
            {peek.dot.place && <p className="ts-where" lang="tr">{peek.dot.place}</p>}
            {peek.dot.line && <p className="ts-line" dir="auto" lang="tr">{peek.dot.line}</p>}
          </div>
        </div>
      )}
    </>
  )
}

// A label for a stretch of the track: a year (all years), a month (a year) or a day (a month). `open` is
// the level it leads to; a day leads nowhere and is plain text.
type Label = { id: string; at: string; text: string; name?: string; open?: string; n?: number }

function labelsOf(level: string, strip: StripCounts): Label[] {
  const named = (text: string, n: number) => `${text}, ${t.memoryCount(formatCount(language, n))}`
  const two = (n: number) => String(n).padStart(2, '0')
  if (!level) return Object.entries(strip.years).map(([year, n]) => ({ id: year, at: `${year}-01-01T00:00:00`, text: year, name: named(year, n), open: year, n }))
  if (level.length === 7) return strip.counts.map((_, i) => ({ id: String(i + 1), at: `${level}-${two(i + 1)}T00:00:00`, text: String(i + 1) }))
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${level}-${two(i + 1)}`
    const n = strip.months[month] ?? 0
    return { id: month, at: `${month}-01T00:00:00`, text: formatMonth(language, month, true), name: named(formatMonth(language, month), n), open: month, n }
  })
}

// Each label is as wide as its stretch of the track, so two never overlap. A number shows only when
// it fits before the end of the track and clear of the last one shown: on a phone with many years, or
// with a month of days, only some show their number.
function Labels({ strip, level, along, onPick }: { strip: StripCounts; level: string; along: (at: string) => number; onPick: (level: string) => void }) {
  const wide = useWide()
  const [box, setBox] = useState<HTMLElement | null>(null)
  const width = useWidth(box)
  const items = labelsOf(level, strip)
  const [text, gap] = !level ? [28, 30] : level.length === 4 ? [24, 26] : [16, wide ? 24 : 56]
  let next = 0
  return (
    <div ref={setBox} className={level.length === 7 ? 'ts-labels ts-days' : 'ts-labels'}>
      {items.map((item, i) => {
        const start = i ? along(item.at) : 0
        const x = start * width
        const quiet = x < next || x + text > width + 1
        if (!quiet) next = x + gap
        const label = <span>{item.text}</span>
        const grow = { flexGrow: (items[i + 1] ? along(items[i + 1]!.at) : 1) - start }
        return item.open === undefined
          ? <p key={item.id} style={grow} data-quiet={quiet || undefined}>{label}</p>
          : <button key={item.id} style={grow} data-quiet={quiet || undefined} disabled={item.n === 0} aria-label={item.name} onClick={() => onPick(item.open!)}>{label}</button>
      })}
    </div>
  )
}
