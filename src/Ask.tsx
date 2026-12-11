import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { language, t } from './i18n.ts'
import { type Source, loadSource, showSources } from './memory.ts'
import { usePopup } from './popup.ts'
import { Retry } from './Retry.tsx'
import { memoryPath, plain, readLevel } from './route.ts'
import { supabase } from './supabase.ts'
import './styles/ask.css'

export type Part = 'archive' | 'whatif'
export type Shown = { id: string; src?: string; by: string }

// The provider budget is shared by the assistant and What if.
let retryAt = 0

function resetFrom(response: Response) {
  const value = response.headers.get('Retry-After')
  const now = Date.now()
  if (!value) return now + 60_000
  const time = /^\d+$/.test(value) ? now + Number(value) * 1_000 : Date.parse(value)
  return Number.isFinite(time) ? Math.max(now + 1_000, time) : now + 60_000
}

// Keep both tabs mounted so their drafts and results survive closing or resizing the popup.
export function Ask({ part, onPart, onClose, onPick, photo, onSessionLost }: { part: Part | null; onPart: (part: Part) => void; onClose: () => void; onPick: (key: string) => void; photo: Shown | null; onSessionLost: () => void }) {
  const dialog = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const [now, setNow] = useState(Date.now)
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1_000))
  const waiting = remaining > 0
  useEffect(() => {
    if (!waiting) return
    const clock = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(clock)
  }, [waiting])
  const said = useRef({ at: 0, text: '' })
  const shown = part !== null
  const [expanded, setExpanded] = useState(false)
  usePopup(shown, dialog, close, onClose, '.ts-ask')
  const common = { waiting, tick: () => setNow(Date.now()), onSessionLost }
  const tab = (id: Part, label: string) => <button role="tab" id={`ask-${id}-tab`} aria-controls={`ask-${id}`} aria-selected={part === id} tabIndex={part === id ? 0 : -1} onClick={() => onPart(id)}>{label}</button>
  const other = part === 'archive' ? 'whatif' : 'archive'
  const turn = (event: { key: string }) => { if (/^Arrow(Left|Right)$/.test(event.key)) { onPart(other); document.getElementById(`ask-${other}-tab`)?.focus() } }
  // The wait is said once to a screen reader, not every second.
  if (waiting && said.current.at !== retryAt) said.current = { at: retryAt, text: t.aiWait(String(remaining)) }
  return <>
    {shown && expanded && <div className="scrim" aria-hidden="true" />}
    <div ref={dialog} className={shown && expanded ? 'ask reader' : 'ask'} role={shown ? 'dialog' : undefined} aria-modal={shown || undefined} aria-label={t.askEzeli} hidden={!shown}>
      <div className="pop-head">
        <h2>{t.askEzeli}</h2>
        <button className="reader-toggle" aria-expanded={expanded} onClick={(event) => { event.currentTarget.focus(); setExpanded(!expanded) }}>
          <span aria-hidden="true">{expanded ? '↙' : '↗'}</span> {expanded ? t.collapse : t.expand}
        </button>
        <button ref={close} aria-label={t.close} onClick={onClose}>×</button>
      </div>
      <div role="tablist" aria-label={t.askEzeli} onKeyDown={turn}>{tab('archive', t.askArchive)}{tab('whatif', t.whatIf)}</div>
      {waiting && <p className="ask-wait"><span role="status" className="ts-live">{said.current.text}</span><span aria-hidden="true">{t.aiWait(String(remaining))}</span></p>}
      <div role="tabpanel" id="ask-archive" aria-labelledby="ask-archive-tab" hidden={part !== 'archive'}>
        <Thread
          {...common} name="archive-assistant" label={t.aiQuestion} note={t.aiArchiveSharing} button={t.aiAsk} marks={part === 'archive'} onPick={(key) => { setExpanded(false); onPick(key) }}
          body={(question) => ({ question })} valid={(data) => typeof data?.answer === 'string' && Array.isArray(data.sourceMemoryKeys) && data.sourceMemoryKeys.every((key: unknown) => typeof key === 'string' && key)}
          done={async (data) => ({ text: data.answer, sources: (await Promise.all(data.sourceMemoryKeys.map(loadSource))).filter((source: Source | null) => source !== null) })}
        />
      </div>
      <div role="tabpanel" id="ask-whatif" aria-labelledby="ask-whatif-tab" hidden={part !== 'whatif'}>
        {photo && (
          <Thread
            key={photo.id} {...common} name="what-if" label={t.aiPremise} note={t.aiPhotoSharing} button={t.aiGenerate} failed={t.aiStoryFailed} optional onPick={onPick}
            before={
              <figure className="ask-photo">
                {photo.src && <img src={photo.src} alt="" />}
                <figcaption><small>{t.aiAbout}</small><span lang="tr">{photo.by}</span></figcaption>
              </figure>
            }
            body={(question) => ({ photoId: photo.id, question: question || undefined })}
            valid={(data) => data?.photoId === photo.id && typeof data.title === 'string' && typeof data.story === 'string'}
            done={(data) => ({ title: data.title, text: data.story, sources: [] })}
          />
        )}
      </div>
    </div>
  </>
}

type Result = { title?: string; text: string; sources: Source[] }
type Entry = { id: number; question: string; state: 'pending' | 'failed' | Result }
/* eslint-disable @typescript-eslint/no-explicit-any */
type ThreadProps = { name: string; label: string; note: string; button: string; failed?: string; optional?: boolean; marks?: boolean; before?: ReactNode; body: (question: string) => object; valid: (data: any) => boolean; done: (data: any) => Result | Promise<Result>; onPick: (key: string) => void; waiting: boolean; tick: () => void; onSessionLost: () => void }

function Thread({ name, label, note, button, failed = t.failedTitle, optional, marks, before, body, valid, done, onPick, waiting, tick, onSessionLost }: ThreadProps) {
  const [text, setText] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const next = useRef(0)
  const log = useRef<HTMLDivElement>(null)
  const requests = useRef(new Set<AbortController>())
  const busy = entries.some((entry) => entry.state === 'pending')
  useEffect(() => () => requests.current.forEach((each) => each.abort()), [])
  useEffect(() => {
    const list = log.current
    const last = list?.lastElementChild
    if (!last || !list.getClientRects().length) return
    // On a short reader the whole tab scrolls, including its composer.
    const scroll = list.closest('.reader') && list.scrollHeight <= list.clientHeight ? list.parentElement! : list
    scroll.scrollTop += last.getBoundingClientRect().top - scroll.getBoundingClientRect().top
  }, [entries])
  const last = marks ? entries.findLast((entry) => typeof entry.state === 'object')?.state : undefined
  useEffect(() => {
    if (marks === undefined) return
    showSources(marks && typeof last === 'object' ? last.sources : [])
    return () => showSources([])
  }, [last, marks])
  const send = async (id: number, question: string) => {
    const stop = new AbortController()
    requests.current.add(stop)
    const set = (state: Entry['state']) => setEntries((list) => list.map((entry) => (entry.id === id ? { ...entry, state } : entry)))
    set('pending')
    const reply = Date.now() < retryAt ? undefined : await supabase.functions.invoke(name, { body: body(question), signal: stop.signal, timeout: 65_000 })
    requests.current.delete(stop)
    if (stop.signal.aborted) return
    if (!reply || reply.response?.status === 429) {
      if (reply?.response) retryAt = resetFrom(reply.response)
      tick()
      setEntries((list) => list.filter((entry) => entry.id !== id))
      return setText((now) => now || question)
    }
    if (reply.response?.status === 401) onSessionLost()
    if (reply.error || reply.response?.status === 401 || !valid(reply.data)) return set('failed')
    const result = await Promise.resolve(done(reply.data)).catch(() => 'failed' as const)
    if (!stop.signal.aborted) set(result)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const question = text.trim()
    if ((!question && !optional) || waiting || busy) return
    const id = next.current++
    setText('')
    setEntries((list) => [...list, { id, question, state: 'pending' }])
    void send(id, question)
  }
  return (
    <>
      {before}
      <div ref={log} className="ask-log" tabIndex={entries.length ? 0 : undefined} aria-live="polite">
        {entries.map(({ id, question, state }) => (
          <div key={id}>
            {question && <p className="ask-me" lang="tr">{question}</p>}
            {state === 'pending' && <p role="status">{t.loading}</p>}
            {state === 'failed' && <div role="alert"><p>{failed}</p><Retry onClick={() => { if (!waiting && !busy) void send(id, question) }} /></div>}
            {typeof state === 'object' && (
              <div className="ask-a">
                {state.title && <h3 lang="tr">{state.title}</h3>}
                <p lang="tr">{state.text}</p>
                {state.sources.length > 0 && <ul aria-label={t.aiSources}>{state.sources.map((source) => <Chip key={source.key} source={source} onPick={onPick} />)}</ul>}
              </div>
            )}
          </div>
        ))}
      </div>
      <form onSubmit={submit}>
        <label>
          {label}
          <textarea maxLength={500} required={!optional} aria-describedby={`ask-${name}-note`} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <p id={`ask-${name}-note`}>{note}</p>
        <button className="btn" aria-describedby={`ask-${name}-note`} disabled={waiting || busy}>{button}</button>
      </form>
    </>
  )
}

function Chip({ source, onPick }: { source: Source; onPick: (key: string) => void }) {
  const path = memoryPath(source.key, readLevel())
  return (
    <li>
      <a className="ask-chip" href={path} onClick={(event) => { if (plain(event)) { event.preventDefault(); onPick(source.key) } }}>
        {source.photo && <img src={source.photo} alt="" />}
        <time dateTime={source.at}>{new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: source.timezone }).format(new Date(source.at))}</time>
      </a>
    </li>
  )
}
