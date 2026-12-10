import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { formatCount, formatMonth, language, t } from './i18n.ts'
import { chooseScope, open, showLevel, usePeople, useStrip } from './memory.ts'
import { usePopup } from './popup.ts'
import { PageStatus } from './Retry.tsx'
import { memoryPath, navigate, plain, useScope, viewing } from './route.ts'
import { marked, matchRanges, searchQuote } from './searchMatch.tsx'
import { useSessionEnded } from './session.ts'
import { supabase } from './supabase.ts'
import './styles/jump.css'

const PAGE = 20
// The database uses this many words; the rest are left out, and the friend is told.
const MOST_WORDS = 8
// A friend typing is searched for once they pause, not at every letter.
const PAUSE_MS = 350

// A memory the search found, with the line (or comment) that has the words: who wrote it and when.
type Row = { key: string; local_at: string; timezone: string; match: { id: string; kind: 'message' | 'comment'; quote: string; at: string; by: string | null } | null }
type Lines = { status: 'searching' | 'failed' } | { status: 'ready'; rows: Row[]; after?: Row; more: boolean; dry: boolean; busy: boolean; pageFailed: boolean; cut: boolean }
// A line is also a link to its memory (a click with a key held is left to the browser).
type Option = { group: 'years' | 'months' | 'people' | 'lines'; body: ReactNode; go: () => void; href?: string }

const wordsOf = (typed: string) => typed.split(/\s+/).filter(Boolean)
// Three letters or digits in a row let the database narrow by index; without one it has to walk the
// memories, which is slow when the words are rare. That is searched only on Enter, not on a pause.
const quick = (typed: string) => /[\p{L}\p{N}]{3}/u.test(wordsOf(typed).slice(0, MOST_WORDS).join(' '))

// One page of memories after the cursor, newest first. Null when the request failed or was cancelled.
async function fetchPage(words: string, after: Row | undefined, signal: AbortSignal): Promise<Row[] | null> {
  const found = await supabase.rpc('search_memories_with_matches', { p_query: words, p_at: after?.local_at ?? null, p_key: after?.key ?? null, p_limit: PAGE }).abortSignal(signal)
  return found.error ? null : (found.data as Row[])
}
// A memory found only by a name has no line to show. A page of such memories is `dry`: the box then stops
// loading by itself (a name is in hundreds of memories) and offers to look further.
const lined = (rows: Row[]) => rows.filter((row) => row.match)
const dry = (page: Row[]) => lined(page).length === 0

// The jump box: one field. Empty it lists the years and the people of the scope on show; typed, the lines and comments
// that have the words (searched as the Search page was), the people by name, the years and the months. A choice leaves
// the box (one Back step) and then opens the memory at the line, or sets the scope, or the level of the strip.
export function Jump({ stage, onSessionLost }: { stage: boolean; onSessionLost: () => void }) {
  const dialog = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [active, setActive] = useState(-1)
  const [lines, setLines] = useState<Lines | null>(null)
  const timer = useRef(0)
  // A new search makes the one on its way stale: its request is cancelled, and if it answers anyway
  // (the generation says) it changes nothing.
  const generation = useRef(0)
  const request = useRef<AbortController | null>(null)
  const searched = useRef('')
  const sessionEnded = useSessionEnded(onSessionLost)
  const close = () => history.back()
  usePopup(true, dialog, field, close, '.jump-open')
  useEffect(() => () => { clearTimeout(timer.current); request.current?.abort() }, [])

  const scope = useScope()
  const strip = useStrip('', undefined, scope)
  const people = usePeople()
  const words = wordsOf(text).slice(0, MOST_WORDS)
  const typed = words.length > 0
  const fits = (label: string) => words.every((word) => matchRanges(label, word).length > 0)
  const mark = (label: string) => marked(label, matchRanges(label, text))
  const count = (n: number) => <small>{t.memoryCount(formatCount(language, n))}</small>
  // A choice leaves the box through its Back step, then acts: on the stage, which another page gives way to.
  const choose = (go: () => void) => () => {
    addEventListener('popstate', () => { if (!stage) navigate('/'); go() }, { once: true })
    history.back()
  }
  const options: Option[] = [
    ...Object.entries(strip?.years ?? {}).sort().reverse().filter(([year]) => !typed || fits(year)).map(([year, n]): Option => ({ group: 'years', body: <><span>{mark(year)}</span>{count(n)}</>, go: choose(() => void showLevel(year, viewing())) })),
    ...(typed ? Object.entries(strip?.months ?? {}).sort().reverse().filter(([month]) => fits(formatMonth(language, month))).slice(0, 24).map(([month, n]): Option => ({ group: 'months', body: <><span>{mark(formatMonth(language, month))}</span>{count(n)}</>, go: choose(() => void showLevel(month, viewing())) })) : []),
    ...people.filter((person) => !typed || fits(person.name)).map((person): Option => ({ group: 'people', body: <span lang="tr">{mark(person.name)}</span>, go: choose(() => void chooseScope(person.id, viewing())) })),
    ...(lines?.status === 'ready' ? lined(lines.rows) : []).map((row): Option => {
      const { id, kind, quote, at, by } = row.match!
      const line = searchQuote(quote, searched.current)
      const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: row.timezone }).format(new Date(at))
      return {
        group: 'lines',
        href: memoryPath(row.key),
        body: <>
          <small>{by && <><span lang="tr">{by}</span> · </>}{date}{kind === 'comment' && ` · ${t.comment}`}</small>
          <span lang="tr" dir="auto">{marked(line, matchRanges(line, searched.current))}</span>
        </>,
        go: choose(() => open(row.key, { jump: { id, kind, query: searched.current } }, undefined, '')),
      }
    }),
  ]
  const ready = lines?.status === 'ready' ? lines : null
  const found = ready ? lined(ready.rows).length : 0

  const run = async (value: string, force = false) => {
    const all = wordsOf(value)
    const asked = all.slice(0, MOST_WORDS).join(' ')
    if (!force && asked === searched.current) return
    searched.current = asked
    const mine = (generation.current += 1)
    request.current?.abort()
    const controller = (request.current = new AbortController())
    if (!asked) return setLines(null)
    setLines({ status: 'searching' })
    const page = await fetchPage(asked, undefined, controller.signal)
    if (mine !== generation.current || controller.signal.aborted) return
    if (!page) return setLines({ status: 'failed' })
    if (page.length === 0 && (await sessionEnded())) return
    if (mine === generation.current) setLines({ status: 'ready', rows: page, after: page.at(-1), more: page.length === PAGE, dry: dry(page), busy: false, pageFailed: false, cut: all.length > MOST_WORDS })
  }
  const more = async () => {
    if (!ready) return
    const mine = generation.current
    setLines({ ...ready, busy: true, pageFailed: false })
    request.current?.abort()
    const controller = (request.current = new AbortController())
    const page = await fetchPage(searched.current, ready.after, controller.signal)
    if (mine !== generation.current) return
    if (!page) return setLines({ ...ready, busy: false, pageFailed: true })
    setLines({ ...ready, rows: [...ready.rows, ...page], after: page.at(-1) ?? ready.after, more: page.length === PAGE, dry: dry(page), busy: false, pageFailed: false })
  }
  // More is fetched when the end of the list is near, also when the list is too short to scroll.
  const near = () => {
    const box = body.current!
    if (ready?.more && !ready.dry && !ready.busy && !ready.pageFailed && box.scrollHeight - box.scrollTop - box.clientHeight < 240) void more()
  }
  useEffect(() => near())
  useEffect(() => { document.getElementById(`jump-${active}`)?.scrollIntoView({ block: 'nearest' }) }, [active])

  const type = (value: string) => {
    setText(value)
    setActive(-1)
    clearTimeout(timer.current)
    // An emptied box goes back to the hint at once; a short word waits for Enter.
    if (wordsOf(value).length === 0) void run(value)
    else if (quick(value)) timer.current = window.setTimeout(() => void run(value), PAUSE_MS)
  }
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((now) => Math.min(options.length - 1, Math.max(-1, now + (event.key === 'ArrowDown' ? 1 : -1))))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (options[active]) return options[active]!.go()
      clearTimeout(timer.current)
      void run(text)
    }
  }
  const group = (name: Option['group'], label: string) => {
    const shown = options.flatMap((option, i) => (option.group === name ? [{ option, i }] : []))
    return shown.length > 0 && (
      <div role="group" aria-label={label}>
        <p aria-hidden="true">{label}</p>
        {shown.map(({ option, i }) => option.href
          ? <a key={i} id={`jump-${i}`} role="option" aria-selected={i === active} tabIndex={-1} href={option.href} onClick={(event) => { if (plain(event)) { event.preventDefault(); option.go() } }}>{option.body}</a>
          : <div key={i} id={`jump-${i}`} role="option" aria-selected={i === active} onClick={option.go}>{option.body}</div>)}
      </div>
    )
  }

  return (
    <>
      <div className="scrim" onClick={close} />
      <div ref={dialog} className="jump" role="dialog" aria-modal="true" aria-label={t.jump}>
        <div className="jump-head">
          <input
            ref={field} role="combobox" aria-label={t.searchLabel} aria-expanded={options.length > 0} aria-controls="jump-list" aria-autocomplete="list" aria-activedescendant={options[active] ? `jump-${active}` : undefined}
            value={text} placeholder={t.searchLabel} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="search" maxLength={200} onChange={(event) => type(event.target.value)} onKeyDown={keys}
          />
          <button aria-label={t.close} onClick={close}>×</button>
        </div>
        <div ref={body} className="jump-body" onScroll={near}>
          {!quick(text) && <p className="jump-note">{t.searchHint}</p>}
          <div id="jump-list" role="listbox" aria-label={t.jump} hidden={options.length === 0}>
            {group('years', t.years)}{group('months', t.months)}{group('people', t.people)}{group('lines', t.lines)}
          </div>
          <p className="ts-live" role="status">{lines?.status === 'searching' ? t.searching : ready && !ready.busy ? (found ? t.linesFound(formatCount(language, found)) : options.length || ready.more ? '' : t.nothingFound) : ''}</p>
          {lines?.status === 'searching' && <p className="jump-note">{t.searching}</p>}
          {lines?.status === 'failed' && <PageStatus busy={false} failed retry={() => void run(text, true)} />}
          {ready && <PageStatus busy={ready.busy} failed={ready.pageFailed} retry={() => void more()} />}
          {ready?.cut && <p className="jump-note">{t.searchCut}</p>}
          {ready?.more && ready.dry && !ready.busy && !ready.pageFailed && <button className="jump-more" onClick={() => void more()}>{t.searchOlder}</button>}
          {ready && !ready.more && options.length === 0 && <p className="jump-note"><strong>{t.nothingFound}</strong> {t.nothingFoundBody}</p>}
        </div>
      </div>
    </>
  )
}
