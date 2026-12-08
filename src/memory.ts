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

// The neighbours of the memory on show are fetched ahead, with their first photo, so a step shows
// at once. An entry is used once and goes stale after a minute.
const AHEAD_MS = 60_000
const ahead = new Map<string, { at: number; found: Promise<Found> }>()

export function prefetch(key: string | null) {
  if (!key || ahead.has(key)) return
  const found = fetchMemory(key)
  ahead.set(key, { at: Date.now(), found })
  void found.then((result) => {
    const photo = result.status === 'ready' ? result.memory.photos[0] : undefined
    if (photo) new Image().src = result.status === 'ready' ? result.links.get(photo.view) ?? '' : ''
  })
}

function take(key: string): Promise<Found> {
  const entry = ahead.get(key)
  ahead.delete(key)
  return entry && Date.now() - entry.at < AHEAD_MS ? entry.found : fetchMemory(key)
}

// The newest memory, for the root address. `null` is an archive with no memory yet.
export function useNewest(wanted: boolean): { key: string | null | undefined; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ key: string | null | undefined; failed: boolean }>({ key: undefined, failed: false })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!wanted) return
    let stale = false
    void supabase.rpc('timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 1, p_inclusive: false, p_person: null }).then((found) => {
      if (!stale) setState(found.error ? { key: undefined, failed: true } : { key: (found.data as { key: string }[])[0]?.key ?? null, failed: false })
    })
    return () => { stale = true }
  }, [wanted, attempt])
  return { ...state, retry: () => { setState({ key: undefined, failed: false }); setAttempt((n) => n + 1) } }
}

export function useMemory(key: string | null): { state: MemoryState; reload: () => void; relink: () => Promise<boolean> } {
  const [state, setState] = useState<MemoryState>({ status: 'loading' })
  const fresh = useRef<{ memory: MemoryDetail; response: Promise<boolean> } | null>(null)
  const latest = useRef(key)
  latest.current = key

  const reload = useCallback(async () => {
    if (!key) return
    // A memory already on show stays until the next one is ready.
    setState((now) => (now.status === 'ready' ? now : { status: 'loading' }))
    const found = await take(key)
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
