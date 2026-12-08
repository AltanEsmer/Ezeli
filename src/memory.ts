import { useCallback, useEffect, useRef, useState } from 'react'
import { sessionGone } from './session.ts'
import { supabase } from './supabase.ts'

export type MemoryDetail = {
  at: string
  chat_name: string
  place?: string | null
  related?: { key: string; at: string; chat_name: string; place: string | null; timezone: string; reason: 'same_chat' | 'same_place' | 'nearby_photos' }[]
  timezone: string
  photos: { message: string; by_id: string | null; view: string; thumb: string; width: number; height: number; by: string }[]
  messages: { id: string; by: string; by_id: string | null; at: string; text: string; clip?: string | null; kind: 'photo' | 'video' | 'gif' | 'voice' | 'document' | 'media' | null }[]
  before: string | null
  after: string | null
}

type Found =
  | { status: 'ready'; memory: MemoryDetail; links: Map<string, string>; years: Promise<string[]> }
  | { status: 'failed' | 'missing' | 'gone' }

// `key` says which memory a ready state is for: the stage keeps showing the last ready memory while
// the next one loads, so a step never blinks through an empty screen.
type MemoryState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'missing' }
  | { status: 'gone' }
  | { status: 'ready'; key: string; memory: MemoryDetail; links: Map<string, string>; otherMonths: string[] }

const LINK_SECONDS = 3600

async function sign(memory: MemoryDetail): Promise<Map<string, string> | null> {
  const photos = [...new Set(memory.photos.flatMap((photo) => [photo.view, photo.thumb]))]
  const clips = memory.messages.flatMap((message) => message.clip ? [message.clip] : [])
  const [pictures, recordings] = await Promise.all([
    supabase.storage.from('photos').createSignedUrls(photos, LINK_SECONDS),
    clips.length ? supabase.storage.from('clips').createSignedUrls(clips, LINK_SECONDS) : null,
  ])
  if (pictures.error) return null
  const links = new Map<string, string>()
  for (const item of [...pictures.data, ...(recordings?.data ?? [])]) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl)
  return links
}

async function otherYearMonths({ at, timezone }: MemoryDetail): Promise<string[]> {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit' }).formatToParts(new Date(at))
  const year = parts.find(({ type }) => type === 'year')!.value.padStart(4, '0')
  const month = parts.find(({ type }) => type === 'month')!.value
  const { data } = await supabase.from('timeline_months').select('month').like('month', `%-${month}`).neq('month', `${year}-${month}`).order('month', { ascending: false })
  return (data as { month: string }[] | null)?.map((row) => row.month) ?? []
}

async function fetchMemory(key: string): Promise<Found> {
  const found = await supabase.rpc('memory_detail', { p_key: key })
  if (found.error) return { status: 'failed' }
  const memory = found.data as MemoryDetail | null
  // A missing Memory and an ended session both return null.
  if (!memory) return { status: (await sessionGone()) ? 'gone' : 'missing' }
  const years = otherYearMonths(memory).catch(() => [])
  const links = await sign(memory)
  return links ? { status: 'ready', memory, links, years } : { status: 'failed' }
}

// The memory on show and its two neighbours are kept, so a step shows at once and a step back asks
// for nothing. Only a memory that loaded is kept, for five minutes (its signed links last an hour).
const KEPT_MS = 5 * 60_000
const kept = new Map<string, { at: number; found: Promise<Found> }>()

function load(key: string): Promise<Found> {
  const entry = kept.get(key)
  if (entry && Date.now() - entry.at < KEPT_MS) return entry.found
  const found = fetchMemory(key)
  kept.set(key, { at: Date.now(), found })
  void found.then((result) => {
    if (result.status !== 'ready' && kept.get(key)?.found === found) kept.delete(key)
  })
  return found
}

// Fetches the neighbours of the memory on show ahead, with their first photo, and forgets the rest.
export function prefetch(shown: string, neighbours: (string | null)[]) {
  for (const key of kept.keys()) if (key !== shown && !neighbours.includes(key)) kept.delete(key)
  for (const key of neighbours) {
    if (key) void load(key).then((result) => {
      const link = result.status === 'ready' ? result.links.get(result.memory.photos[0]?.view ?? '') : undefined
      if (link) new Image().src = link
    })
  }
}

// The newest memory, for the root address. `null` is an archive with no memory yet.
// `gone` is an ended session: it also finds no memory, so it is asked about before saying so.
type Newest = { key: string | null | undefined; failed: boolean; gone: boolean }
const NO_NEWEST: Newest = { key: undefined, failed: false, gone: false }

export function useNewest(wanted: boolean): Newest & { retry: () => void } {
  const [state, setState] = useState(NO_NEWEST)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!wanted) return
    let stale = false
    void supabase.rpc('timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 1, p_inclusive: false, p_person: null }).then(async (found) => {
      const key = found.error ? undefined : (found.data as { key: string }[])[0]?.key ?? null
      const gone = !key && (await sessionGone())
      if (!stale) setState({ key, failed: !!found.error && !gone, gone })
    })
    return () => { stale = true }
  }, [wanted, attempt])
  return { ...state, retry: () => { setState(NO_NEWEST); setAttempt((n) => n + 1) } }
}

export function useMemory(key: string | null): { state: MemoryState; reload: () => void; relink: () => Promise<boolean> } {
  const [state, setState] = useState<MemoryState>({ status: 'loading' })
  const fresh = useRef<{ memory: MemoryDetail; response: Promise<boolean> } | null>(null)
  const latest = useRef(key)
  latest.current = key

  const reload = useCallback(async () => {
    if (key === null) return
    // A memory already on show stays until the next one is ready.
    setState((now) => (now.status === 'ready' ? now : { status: 'loading' }))
    const found = await load(key)
    if (latest.current !== key) return
    if (found.status !== 'ready') return setState({ status: found.status })
    const { memory, links, years } = found
    setState({ status: 'ready', key, memory, links, otherMonths: [] })
    void years.then((otherMonths) => setState((current) => current.status === 'ready' && current.memory === memory
      ? { ...current, otherMonths } : current))
  }, [key])

  // A loaded memory shares one refresh across media that fail while its links are being replaced.
  const relink = useCallback(() => {
    if (state.status !== 'ready') return Promise.resolve(false)
    const memory = state.memory
    if (fresh.current?.memory !== memory) {
      const response = sign(memory).then((links) => {
        if (links) setState((current) => current.status === 'ready' && current.memory === memory
          ? { ...current, links } : current)
        return links !== null
      })
      fresh.current = { memory, response }
    }
    return fresh.current.response
  }, [state])

  useEffect(() => { void reload() }, [reload])
  return { state, reload, relink }
}
