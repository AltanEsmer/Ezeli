import { Retry } from './Retry.tsx'
import { type KeyboardEvent as ReactKeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Ask, type Part, type Shown } from './Ask.tsx'
import { type Language, formatDate, formatDateTime, formatNameParts, language, t } from './i18n.ts'
import { Notice } from './Notice.tsx'
import { usePopup } from './popup.ts'
import { SmallGlobe } from './Places.tsx'
import { CommentField, Comments, useComments } from './Comments.tsx'
import { fadeMs } from './fade.ts'
import { Keep } from './Keep.tsx'
import { useWide } from './photos.tsx'
import { type MemoryDetail, chooseScope, follows, forgetMove, movedTo, open, openMonth, openOldest, prefetch, useMemory, useNewest, usePerson } from './memory.ts'
import type { Person } from './session.ts'
import { KEPT, cameFrom, clearOpeningPhoto, follow, goBack, memoryPath, monthPath, navigate, plain, pushLayer, query, quotePath, showLayer, conversationJump, readLevel, useJumpId, useLayer, useLevel, useOpening, useScope, viewed } from './route.ts'
import { type SearchJump, marked, matchRanges, useJumpTarget } from './searchMatch.tsx'
import { type Direction, Steps, Strip } from './Strip.tsx'
import { Pic, Viewer } from './Viewer.tsx'

const relatedLabel = { same_chat: 'relatedSameChat', same_place: 'relatedSamePlace', nearby_photos: 'relatedNearbyPhotos' } as const

// The stage shows one memory and the timeline strip. Stepping replaces the current entry.
export function Stage({ memoryKey, month, person, onSessionLost }: { memoryKey?: string; month?: string; person: Person; onSessionLost: () => void }) {
  const scope = useScope()
  const who = usePerson(scope)
  const newest = useNewest(memoryKey === undefined && !month, scope)
  const level = useLevel()
  const jumped = useJumpId()
  const [monthFailed, setMonthFailed] = useState(false)
  const wanted = memoryKey ?? newest.key ?? null
  const { state, reload, relink } = useMemory(wanted, scope)
  const wide = useWide()
  const track = useRef<HTMLDivElement>(null)
  const [ask, setAsk] = useState<Part | null>(() => (history.state?.layer === 'ask' ? 'archive' : null))
  const [photo, setPhoto] = useState<Shown | null>(null)
  // Preserve the memory on show when leaving the compact Ask Ezeli or Add memory popup.
  const asked = useRef<{ depth: number; at: string } | null>(null)
  if (history.state?.layer === 'ask' || history.state?.layer === 'add') asked.current = { depth: history.state.depth, at: location.pathname + location.search }
  useEffect(() => {
    const moved = () => {
      if (history.state?.layer === 'ask') return setAsk((now) => now ?? 'archive')
      setAsk(null)
      if (history.state?.layer === 'add') return
      const was = asked.current
      asked.current = null
      if (was && (history.state?.depth ?? 0) === was.depth - 1 && location.pathname + location.search !== was.at) navigate(was.at, { replace: true, keep: true })
    }
    addEventListener('popstate', moved)
    return () => removeEventListener('popstate', moved)
  }, [])
  const showAsk = (part: Part) => {
    const push = () => { if (history.state?.layer !== 'ask') pushLayer('ask'); setAsk(part) }
    if (history.state?.layer !== 'add') return push()
    addEventListener('popstate', push, { once: true })
    history.back()
  }
  const hideAsk = () => (history.state?.layer === 'ask' ? history.back() : setAsk(null))
  // A source opens in the scope Everyone: the popup's entry is left, the memory opens in the one before it (so
  // Back stays on the memory) and a wide screen opens the popup again; a narrow sheet covers the page.
  const pick = (key: string) => {
    if (history.state?.layer !== 'ask') return open(key, {}, undefined, '')
    const part = ask
    addEventListener('popstate', () => { open(key, {}, undefined, ''); if (wide && part) { pushLayer('ask'); setAsk(part) } }, { once: true })
    history.back()
  }
  // Set by a step made while something had the focus: a memory that goes away takes the focus with
  // it, so it is put on the track. A step with nothing focused leaves it so.
  const refocus = useRef(false)
  const ready = state.status === 'ready' ? state : null
  // A line of the jump box in the memory on show is a new scene, as its words are marked there: the key follows once the memory is the one asked for.
  const scene = useRef('')
  if (ready && ready.key === wanted && jumped) scene.current = jumped
  // The neighbours of a memory that is still in another scope are not stepped to.
  const { before, after } = ready?.scope === scope ? ready.memory : { before: null, after: null }

  useEffect(() => {
    if (!ready) return
    viewed(ready.key)
    if (!conversationJump()) window.scrollTo(0, 0)
    prefetch(ready.key, [before, after], scope)
    if (!refocus.current) return
    refocus.current = false
    const now = document.activeElement
    if (!now || now === document.body || (now as HTMLButtonElement).disabled) track.current?.focus()
  }, [ready?.key, ready?.scope]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { forgetMove(); viewed('') }, [])
  useEffect(() => {
    if (month) void openMonth(month).then((ok) => setMonthFailed(!ok))
  }, [month])

  const lost = state.status === 'gone' || newest.gone || who?.status === 'gone'
  useEffect(() => {
    if (lost) onSessionLost()
  }, [lost, onSessionLost])

  // A press made while the next memory loads is kept (the last one) and made once that one is on show.
  const queued = useRef<Direction | null>(null)
  const step = (direction: Direction) => {
    if (ready && wanted !== ready.key) return void (queued.current = direction)
    const to = direction === 'older' ? before : after
    if (!to) return
    refocus.current = document.activeElement !== document.body
    open(to, { direction })
  }
  useEffect(() => {
    const next = queued.current
    queued.current = null
    if (next) step(next)
  }, [ready?.key, ready?.scope]) // eslint-disable-line react-hooks/exhaustive-deps

  // Wait for the memory to load before timing the next step so playback cannot pile up steps.
  const [playing, setPlaying] = useState(false)
  const caughtUp = !!ready && ready.key === wanted
  useEffect(() => {
    if (!playing) return
    if (!ready) return setPlaying(false)
    const timer = caughtUp ? setTimeout(() => (after && !document.querySelector('[role="dialog"]') ? step('newer') : setPlaying(false)), 4000) : undefined
    const stop = (event: Event) => ((event.target as Element).closest?.('.ts-play') && (event.type === 'pointerdown' || ['Enter', ' '].includes((event as KeyboardEvent).key))) || setPlaying(false)
    const events = ['pointerdown', 'keydown', 'wheel', 'popstate', 'visibilitychange']
    for (const name of events) addEventListener(name, stop, true)
    return () => {
      clearTimeout(timer)
      for (const name of events) removeEventListener(name, stop, true)
    }
  }, [playing, ready?.key, caughtUp]) // eslint-disable-line react-hooks/exhaustive-deps
  const play = async () => setPlaying(!playing && (after !== null || await openOldest(ready?.key)))
  const stepKey = useRef(step)
  stepKey.current = step
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.target as Element).closest('input, textarea, select, audio, video, [contenteditable], [role="slider"]') || document.querySelector('[role="dialog"]')) return
      stepKey.current(event.key === 'ArrowLeft' ? 'older' : 'newer')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (lost || (month && !monthFailed)) return <div aria-busy="true" aria-label={t.loading} />
  if (newest.failed || monthFailed) return <Failed onRetry={newest.failed ? newest.retry : () => { setMonthFailed(false); void openMonth(month!).then((ok) => setMonthFailed(!ok)) }} />
  if (who?.status === 'missing') {
    return <Notice title={t.personMissingTitle} body={t.personMissingBody}>
      <button className="btn" onClick={toNewest}>{t.newestMemory}</button>
    </Notice>
  }
  // A person with no memory: the way out is Everyone. (Not until the person is known: a missing one says so.)
  if (memoryKey === undefined && newest.key === null && who?.status !== 'loading') {
    return <section className="tl-note">
      <h1>{scope === KEPT ? t.nothingKeptTitle : t.emptyTitle}</h1>
      <p>{scope === KEPT ? t.keepHow : t.emptyBody}</p>
      {/* An empty scope leads back to Everyone. An empty archive has no strip, and Add memory lives in it. */}
      {scope ? <button className="btn" onClick={() => void chooseScope('')}>{t.everyone}</button>
        : <button className="btn" aria-haspopup="dialog" onClick={() => showLayer('add')}>{t.addMemory}</button>}
    </section>
  }
  if (state.status === 'failed') return <Failed onRetry={reload} />
  if (state.status === 'missing') {
    return <Notice title={t.memoryMissingTitle} body={t.memoryMissingBody}>
      <button className="btn" onClick={toNewest}>{t.newestMemory}</button>
    </Notice>
  }
  if (!ready) return <div aria-busy="true" aria-label={t.loading} />
  const move = movedTo(ready.key)
  return (
    <div className={`stage${level ? ' ts-closer' : ''}${ask ? ' asking' : ''}`} aria-busy={wanted !== ready.key}>
      <Scene key={ready.key + scene.current} move={move} memory={ready.memory} memoryKey={ready.key} person={person} onSessionLost={onSessionLost} links={ready.links} otherMonths={ready.otherMonths} relink={relink} onShow={setPhoto} onWhatIf={() => showAsk('whatif')} />
      {wide && <Steps before={before} after={after} onStep={step} />}
      <Strip shown={ready.key} busy={wanted !== ready.key} before={before} after={after} onStep={step} track={track} playing={playing} onPlay={() => void play()} asking={ask !== null} onAsk={() => (ask ? hideAsk() : showAsk('archive'))} />
      <Ask part={ask} onPart={setAsk} onClose={hideAsk} onPick={pick} photo={photo} onSessionLost={onSessionLost} />
    </div>
  )
}

// From a page that shows no memory: the newest memory takes its place, so Back does not return to it.
const toNewest = () => navigate('/', { replace: true })
function Failed({ onRetry }: { onRetry: () => void }) {
  return <Notice title={t.failedTitle} body={t.failedBody}>
    <Retry onClick={onRetry} />
    {/* Not where the newest memory is the one that failed: the button would lead back here. */}
    {location.pathname + location.search !== '/' && <button className="btn" onClick={toNewest}>{t.newestMemory}</button>}
  </Notice>
}

// A column that scrolls on its own fades over its last stretch while there is more below.
function useMore() {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setMore(element.scrollHeight - element.scrollTop - element.clientHeight > 12)
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    for (const child of element.children) watch.observe(child)
    return () => {
      element.removeEventListener('scroll', measure)
      watch.disconnect()
    }
  }, [])
  return { box, more }
}

function Scene({ memory, memoryKey, person, onSessionLost, links, otherMonths, relink, move, onShow, onWhatIf }: { move: ReturnType<typeof movedTo>; memory: MemoryDetail; memoryKey: string; person: Person; onSessionLost: () => void; links: Map<string, string>; otherMonths: string[]; relink: () => Promise<boolean>; onShow: (photo: Shown) => void; onWhatIf: () => void }) {
  const [jump] = useState(conversationJump)
  const wide = useWide()
  const level = useLevel()
  const scope = useScope()
  const from = cameFrom()
  const comments = useComments(memoryKey, onSessionLost)
  const column = useMore()
  const expanded = useLayer() === 'comments'
  const side = useRef<HTMLDivElement>(null)
  const expandComments = useRef<HTMLButtonElement>(null)
  const collapseComments = useRef<HTMLButtonElement>(null)
  const closeComments = () => history.back()
  usePopup(expanded, side, collapseComments, closeComments, expandComments)
  // The photo a memory opens on (chosen in Places): at the start, and when it is the memory already on show.
  const opening = useOpening()
  const indexOf = (id?: string) => memory.photos.findIndex((each) => each.message === id)
  const [selected, setSelected] = useState(() => Math.max(0, indexOf(opening)))
  const [open, setOpen] = useState<number | null>(null)
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<number>(undefined)
  const count = memory.photos.length
  const photo = memory.photos[selected]!
  useEffect(() => onShow({ id: photo.message, src: links.get(photo.thumb), by: photo.by }), [photo.message, links]) // eslint-disable-line react-hooks/exhaustive-deps
  const sentAt = (memory.messages.find((m) => m.id === photo.message)?.at ?? memory.at)

  const show = (index: number) => {
    pushLayer()
    clearTimeout(timer.current)
    setLeaving(false)
    setOpen(index)
  }
  useEffect(() => {
    if (indexOf(opening) < 0) return
    setSelected(indexOf(opening))
    clearOpeningPhoto()
  }, [opening, memory.photos]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const closed = () => {
      if ((history.state as { layer?: boolean } | null)?.layer === true) return
      // Any layer that closes comes through here (a popup too): one timer at a time, or an older one outlives `show`.
      clearTimeout(timer.current)
      setLeaving(true)
      timer.current = window.setTimeout(() => setOpen(null), fadeMs())
    }
    window.addEventListener('popstate', closed)
    return () => {
      window.removeEventListener('popstate', closed)
      clearTimeout(timer.current)
    }
  }, [])

  const senders = new Map(memory.photos.map((each) => [each.by, each.by_id]))
  const [beforeNames, afterNames] = t.sentBy('\0').split('\0')
  const shape = Math.min(1.5, Math.max(0.8, memory.photos[0]!.width / memory.photos[0]!.height))
  const shapes = { '--ar': `${photo.width}/${photo.height}`, '--arn': photo.width / photo.height, '--arp': shape } as React.CSSProperties

  return (
    <div className={move?.quick ? 'scene quick' : move?.direction ? `scene ${move.direction}` : 'scene'}>
      <figure className="left">
        <div className="frame">
          <div className="photo" style={shapes}>
            <button className="big" aria-label={t.openPhoto(String(selected + 1))} onClick={() => show(selected)}>
              <Pic key={photo.view} src={links.get(photo.view)} alt={t.photoBy(photo.by)} width={photo.width} height={photo.height} relink={relink} loading="eager" />
            </button>
            {count > 1 && <div className="set" role="group" aria-label={t.photos}>
              {memory.photos.map((each, index) => (
                <button key={each.view} aria-pressed={index === selected} aria-label={t.openPhoto(String(index + 1))} onClick={() => setSelected(index)}>
                  <Pic src={links.get(each.thumb)} alt={t.photoBy(each.by)} width={each.width} height={each.height} relink={relink} loading="lazy" />
                </button>
              ))}
            </div>}
          </div>
        </div>
        <figcaption>
          <span><span lang="tr">{named(photo.by, photo.by_id, memoryKey)}</span>, {formatTime(language, sentAt, memory.timezone)}</span>
          {count > 1 && <span>{selected + 1} / {count}</span>}
        </figcaption>
      </figure>
      {expanded && <div className="scrim" aria-hidden="true" />}
      <div ref={side} className={expanded ? 'side reader' : 'side'} role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined} aria-label={expanded ? t.comments : undefined}>
        <header className="when">
          {from && <button className="back" onClick={() => goBack(from.path)}>
            <span aria-hidden="true">← </span>
            {from.path === quotePath ? t.quoteGame : t.relatedMemories}
          </button>}
          <h1>{(memory.place != null ? formatDateTime : formatDate)(language, memory.at, memory.timezone)}</h1>
          <p className="place" lang="tr">{memory.place || memory.chat_name}</p>
          <SmallGlobe memoryKey={memoryKey} photo={photo.message} />
          <div className="facts">
            <p>{t.photoCount(String(count))}</p>
            <p>
              {beforeNames}
              {formatNameParts(language, [...senders.keys()]).map((part, i) => (part.name ? <span key={i} lang="tr">{named(part.text, senders.get(part.text)!, memoryKey)}</span> : part.text))}
              {afterNames}
            </p>
            {otherMonths.length > 0 && <details className="years" onKeyDown={yearMenuKeys} onToggle={(event) => { if (!wide && event.currentTarget.open) event.currentTarget.scrollIntoView({ block: 'start' }) }}>
              <summary>{t.otherYears}</summary>
              <div>
                {otherMonths.map((month) => {
                  const path = monthPath(month) + query(scope)
                  return <a key={month} href={path} onClick={follow(path)}>{month.slice(0, 4)}</a>
                })}
              </div>
            </details>}
          </div>
        </header>
        {expanded && <button ref={collapseComments} className="reader-toggle comments-close" aria-expanded="true" onClick={closeComments}>
          <span aria-hidden="true">↙</span> {t.collapseComments}
        </button>}
        <div ref={column.box} tabIndex={expanded ? 0 : undefined} className={column.more ? 'talk more' : 'talk'}>
          <div className="panels">
            <Talk jump={jump?.kind === 'message' ? jump : undefined} memoryKey={memoryKey} memory={memory} links={links} relink={relink} onPhoto={(index) => (wide ? setSelected(index) : show(index))} />
            <Comments jump={jump?.kind === 'comment' ? jump : undefined} comments={comments} person={person} onSessionLost={onSessionLost} />
            {!!memory.related?.length && <section className="related" aria-labelledby="related-memories">
              <h2 id="related-memories">{t.relatedMemories}</h2>
              {memory.related.map((candidate) => {
                const path = memoryPath(candidate.key, level)
                const go = follow(path, { path: memoryPath(memoryKey, level, scope) })
                return <a key={candidate.key} href={path} onClick={(event) => { follows(candidate.key); go(event) }}>
                  <span>
                    <time dateTime={candidate.at}>{formatDateTime(language, candidate.at, candidate.timezone, 'long')}</time> · <span lang="tr">{candidate.place?.trim() || candidate.chat_name}</span>
                  </span>
                  <small>{t[relatedLabel[candidate.reason]]}</small>
                </a>
              })}
            </section>}
          </div>
        </div>
        <CommentField comments={comments} onSessionLost={onSessionLost}>
          <Keep memoryKey={memoryKey} memory={memory} onSessionLost={onSessionLost} />
          <button type="button" className="whatif" onClick={(event) => { event.currentTarget.focus(); onWhatIf() }}>
            <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0c.5 4.200 3.800 7.500 8 8-4.200.500-7.500 3.800-8 8-.5-4.200-3.800-7.500-8-8 4.200-.500 7.500-3.800 8-8z" /></svg>
            {t.whatIf}
          </button>
          {!expanded && <button ref={expandComments} className="reader-toggle" type="button" aria-haspopup="dialog" aria-expanded="false" onClick={() => showLayer('comments')}><span aria-hidden="true">↗</span> {t.expandComments}</button>}
        </CommentField>
      </div>
      {open !== null && <Viewer photos={memory.photos} links={links} relink={relink} start={open} leaving={leaving} onClose={() => history.back()} />}
    </div>
  )
}

function yearMenuKeys(event: ReactKeyboardEvent<HTMLDetailsElement>) {
  event.stopPropagation()
  if (event.key === 'Escape' && event.currentTarget.open) {
    event.currentTarget.open = false
    event.currentTarget.querySelector('summary')?.focus()
  }
}

function Talk({ memory, memoryKey, links, relink, onPhoto, jump }: { jump?: SearchJump; memory: MemoryDetail; memoryKey: string; links: Map<string, string>; relink: () => Promise<boolean>; onPhoto: (index: number) => void }) {
  const photoOf = new Map(memory.photos.map((photo, index) => [photo.message, index]))
  const total = memory.messages.length
  const first = Math.max(0, memory.messages.findIndex((m) => photoOf.has(m.id)))
  const matched = jump ? memory.messages.findIndex((message) => message.id === jump.id) : -1
  const from = Math.max(0, (matched < 0 ? first : matched) - 3)
  const [range, setRange] = useState(total <= 12 ? { from: 0, to: total } : { from, to: Math.min(total, from + 9) })

  const target = useJumpTarget(matched >= 0)

  return (
    <section className="mem-talk" aria-label={t.conversation}>
      {range.from > 0 && <button className="mem-more" onClick={() => setRange({ ...range, from: 0 })}>
        {t.earlierMessages(String(range.from))}
      </button>}
      {groups(memory, range.from, range.to).map((group) => (
        <div className="mem-grp" key={group.messages[0]!.id}>
          {group.day && <p className="mem-day" role="heading" aria-level={3}>{formatDate(language, group.day, memory.timezone)}</p>}
          <div className="mem-who">
            <span role="heading" aria-level={4} lang="tr">{named(group.by, group.messages[0]!.by_id, memoryKey)}</span>
            <time dateTime={group.messages[0]!.at}>{formatTime(language, group.messages[0]!.at, memory.timezone)}</time>
          </div>
          {group.messages.map((message) => {
            const index = photoOf.get(message.id)
            const photo = index === undefined ? undefined : memory.photos[index]
            const clip = message.clip ? links.get(message.clip) : undefined
            const active = jump?.id === message.id
            return (
              <div ref={active ? target : undefined} tabIndex={active ? -1 : undefined} className={photo && !message.text ? 'mem-msg solo' : 'mem-msg'} key={message.id}>
                {photo && <button className="mem-mini" aria-label={t.openPhoto(String(index! + 1))} onClick={() => onPhoto(index!)}>
                  <Pic src={links.get(photo.thumb)} alt={t.photoBy(photo.by)} width={photo.width} height={photo.height} relink={relink} loading="lazy" />
                </button>}
                {clip && <Clip src={clip} video={message.clip!.endsWith('.mp4')} relink={relink} />}
                {!photo && !clip && (!message.text || message.kind === 'video' || message.kind === 'voice') &&
                  <p className="mem-gone">{placeholder(message.kind)}</p>}
                {message.text && <p dir="auto" lang="tr">{linkify(message.text, active ? jump.query : '')}</p>}
              </div>
            )
          })}
        </div>
      ))}
      {range.to < total && <button className="mem-more" onClick={() => setRange({ ...range, to: total })}>
        {t.laterMessages(String(total - range.to))}
      </button>}
    </section>
  )
}

function Clip({ src, video, relink }: { src: string; video: boolean; relink: () => Promise<boolean> }) {
  const [attempt, setAttempt] = useState(0)
  const label = video ? t.video : t.voice
  if (attempt === 2) return <p className="mem-gone">{label}</p>
  const retry = () => {
    if (attempt > 0) return setAttempt(2)
    void relink().then((ok) => setAttempt(ok ? 1 : 2))
  }
  const props = { className: 'mem-clip', src, controls: true, preload: 'none', 'aria-label': label, onError: retry }
  return video ? <video key={attempt} {...props} playsInline /> : <audio key={attempt} {...props} />
}

// A name that has a lasting id is a link: it makes that person the scope, and the memory stays when the
// person is in it. (A modified click opens the address in the browser's own way.)
function named(name: string, id: string | null, key: string) {
  if (!id) return name
  return <a className="nm" href={memoryPath(key, readLevel(), id)} onClick={(event) => { if (plain(event)) { event.preventDefault(); void chooseScope(id, key) } }}>{name}</a>
}

type Group = { by: string; day: string | null; messages: MemoryDetail['messages'] }

// Group consecutive messages by sender and local day.
function groups(memory: MemoryDetail, from: number, to: number): Group[] {
  const dayOf = (moment: string) => new Intl.DateTimeFormat('en-CA', { timeZone: memory.timezone }).format(new Date(moment))
  const result: Group[] = []
  let today = dayOf(memory.at)
  for (const message of memory.messages.slice(from, to)) {
    const day = dayOf(message.at)
    const changed = day !== today
    today = day
    const last = result[result.length - 1]
    if (last && !changed && last.by === message.by) last.messages.push(message)
    else result.push({ by: message.by, day: changed ? message.at : null, messages: [message] })
  }
  return result
}

function placeholder(kind: MemoryDetail['messages'][number]['kind']): string {
  switch (kind) {
    case 'video':
      return t.video
    case 'voice':
      return t.voice
    case 'document':
      return t.document
    case 'gif':
      return t.gif
    case 'media':
      return t.mediaNotInExport
    default:
      return t.photo
  }
}

function formatTime(lang: Language, moment: string, zone: string): string {
  return new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(new Date(moment))
}

// Only web addresses without credentials become links.
const ADDRESS = /(?:https?:\/\/|www\.)[^\s<>]+/gi
function linkify(text: string, query: string): ReactNode[] {
  const parts: ReactNode[] = []
  const ranges = query ? matchRanges(text, query) : []
  let from = 0
  for (const found of text.matchAll(ADDRESS)) {
    let shown = found[0]
    for (;;) {
      // Punctuation that ends a sentence, and a bracket that closes one, are not the address.
      const trimmed = shown.replace(/[.,;:!?'"”’]+$/, '')
      const closing = trimmed.endsWith(')') && count(trimmed, '(') < count(trimmed, ')')
      shown = closing ? trimmed.slice(0, -1) : trimmed
      if (!closing) break
    }
    const href = webAddress(shown)
    if (!href) continue
    const start = found.index!
    parts.push(...marked(text.slice(from, start), ranges, from))
    parts.push(
      <a key={start} href={href} target="_blank" rel="noopener noreferrer">
        {marked(shown, ranges, start)}
      </a>,
    )
    from = start + shown.length
  }
  parts.push(...marked(text.slice(from), ranges, from))
  return parts
}

const count = (text: string, char: string) => text.split(char).length - 1

function webAddress(shown: string): string | null {
  try {
    const url = new URL(/^www\./i.test(shown) ? `https://${shown}` : shown)
    const real = (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password && /^[^.]+(\.[^.]+)+$/.test(url.hostname)
    return real ? url.href : null
  } catch {
    return null
  }
}
