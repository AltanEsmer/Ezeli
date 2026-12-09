import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { memoryPath, monthPath, navigate, readLevel } from './route.ts'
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

// Where a memory is among all of them, in the order the arrows step through. The stage and the strip
// ask only here for counts and places.
export type Place = { key: string; at: string; position: number }
// One memory of a stretch that holds few enough for a dot each. `photo` is a path in the private bucket.
export type Dot = { key: string; at: string; photo: string | null; line: string | null; place: string | null }
// What a stretch holds. `total` is the whole archive; `first` and `last` are the ends of the stretch;
// `memories` is there only when the stretch holds 80 or fewer, and `links` signs their photos.
export type Strip = {
  total: number; first: Place; last: Place; from: string; to: string; counts: number[]
  years: Record<string, number>; months: Record<string, number>; memories?: Dot[]; links?: Map<string, string>
}

// What the strip shows is a level: '' for all years, '2024' for a year, '2024-08' for a month. Each
// level keeps its own counts for five minutes and shares them with everyone who shows them. The places
// learned go with the counts of all years (a place does not depend on the level), as an import or a
// hidden memory changes both. `shown` is the last answer of each level: missing until the first one,
// null when the request failed.
const counted = new Map<string, { at: number; found: Promise<Strip | null> }>()
const shown = new Map<string, Strip | null>()
const watching = new Set<() => void>()
const places = new Map<string, Place>()

const tell = () => { for (const each of watching) each() }

// The stretch of a level as the strip writes it: the clock time, no zone, up to but not including `p_to`.
function bounds(level: string): { p_from?: string; p_to?: string } {
  if (!level) return {}
  const [year, month] = level.split('-').map(Number) as [number, number | undefined]
  const next = month ? new Date(Date.UTC(year, month, 1)) : new Date(Date.UTC(year + 1, 0, 1))
  return { p_from: `${level}${month ? '' : '-01'}-01T00:00:00`, p_to: `${next.toISOString().slice(0, 10)}T00:00:00` }
}
// A bar for each day of a month, 96 slices for anything longer.
const slices = (level: string) => level.length === 7 ? new Date(Date.UTC(+level.slice(0, 4), +level.slice(5), 0)).getUTCDate() : 96

function loadStrip(level: string): Promise<Strip | null> {
  const entry = counted.get(level)
  if (entry && Date.now() - entry.at < KEPT_MS) return entry.found
  if (!level) places.clear()
  const found = Promise.resolve(supabase.rpc('timeline_strip', { ...bounds(level), p_slices: slices(level) })).then(({ data, error }) => {
    const strip = error || !(data as Strip | null)?.total || !(data as Strip).first ? null : (data as Strip)
    if (counted.get(level)?.found !== found) return strip
    // A failed request is asked again the next time a memory is opened.
    if (!strip) counted.delete(level)
    shown.set(level, strip)
    tell()
    // The small photos of the dots are signed in one request, after the strip is drawn.
    const paths = [...new Set(strip?.memories?.flatMap((dot) => dot.photo ?? []))]
    if (paths.length) {
      void supabase.storage.from('photos').createSignedUrls(paths, LINK_SECONDS).then(({ data: signed }) => {
        if (counted.get(level)?.found !== found || !signed) return
        shown.set(level, { ...strip!, links: new Map(signed.flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])) })
        tell()
      })
    }
    return strip
  })
  counted.set(level, { at: Date.now(), found })
  return found
}

const watch = (listener: () => void) => {
  watching.add(listener)
  return () => { watching.delete(listener) }
}

// The strip of a level. `shownKey` is the memory on show: each new memory asks for the counts again
// once they are five minutes old.
export function useStrip(level = '', shownKey?: string): Strip | null | undefined {
  useEffect(() => { void loadStrip(level) }, [level, shownKey])
  return useSyncExternalStore(watch, () => shown.get(level))
}

async function whereIs(args: { p_key: string } | { p_at: string; p_from?: string; p_to?: string }): Promise<Place | null> {
  const { data } = await supabase.rpc('timeline_place', args)
  const place = data as Place | null
  if (place) places.set(place.key, place)
  return place
}

// The place of the memory on show. The last one stays until the new one is known; when it cannot be
// found there is none, so the count and the marker never stay on another memory. Each new memory also
// asks for the counts of all years again once they are five minutes old.
export function usePlace(key: string): Place | null {
  const [place, setPlace] = useState<Place | null>(null)
  useEffect(() => {
    void loadStrip('')
    const known = places.get(key)
    if (known) return setPlace(known)
    let stale = false
    void whereIs({ p_key: key }).then((found) => { if (!stale) setPlace(found) })
    return () => { stale = true }
  }, [key])
  return place
}

// A move to another memory: which way it went (the stage slides in from there), or `quick` (a drag:
// a short change that does not slide). Every move replaces the history entry, so Back leaves the stage.
type Move = { direction?: 'older' | 'newer'; quick?: boolean }
let moved: (Move & { to: string }) | null = null
export const movedTo = (key: string) => (moved?.to === key ? moved : null)
// Leaving the stage forgets the last move: a memory opened again later does not slide.
export const forgetMove = () => { moved = null }

function go(key: string, how: Move, level = readLevel()) {
  moved = { to: key, ...how }
  navigate(memoryPath(key, level), { replace: true })
}

// A step to a known memory. It wins over a place that is still being looked for (`steps` counts them).
let steps = 0
export function open(key: string, how: Move = {}, level?: string) {
  steps += 1
  wanted = null
  go(key, how, level)
}

// Play pressed at the newest memory starts again from the oldest (the same path the older arrow ends at:
// once scopes exist, the oldest in scope). False when it could not be found or is the one on show.
export async function openOldest(shown?: string): Promise<boolean> {
  const first = (await loadStrip(''))?.first.key
  if (!first || first === shown) return false
  open(first, { direction: 'older' })
  return true
}

export const setLevel = (level: string) => navigate(location.pathname + (level ? `?in=${level}` : '') + location.hash, { replace: true, keep: true })

// The first memory at or after the start of a stretch (a level), if any. Throws when the request fails.
async function firstFrom(level: string): Promise<{ key: string; local_at: string } | undefined> {
  const start = `${level}${level.length === 4 ? '-01' : ''}-01T00:00:00`
  const { data, error } = await supabase.rpc('timeline_page', { p_newer: true, p_at: start, p_key: '', p_limit: 1, p_inclusive: true, p_person: null })
  if (error) throw error
  return (data as { key: string; local_at: string }[])[0]
}

// Shows another level, replacing the history entry. The memory on show (`key`) stays when it is inside
// the stretch; when not, the first memory of the stretch opens with it, so the marker is always on the
// strip. The last press wins, and a step or a press on the track after it wins over it (`levels`).
let levels = 0
export async function showLevel(level: string, key: string) {
  const turn = (levels += 1)
  const step = steps
  const late = () => turn !== levels || step !== steps
  const from = places.get(key) ?? await whereIs({ p_key: key })
  if (late()) return
  if (!level || from?.at.startsWith(level)) return setLevel(level)
  const first = await firstFrom(level).catch(() => undefined)
  if (!first?.local_at.startsWith(level) || late()) return
  open(first.key, { direction: from && first.local_at < from.at ? 'older' : 'newer' }, level)
}

// A link on the stage to another memory keeps the level: the strip follows the memory to its stretch.
export const follows = (key: string) => { moved = { to: key } }

// Opens the memory nearest a moment (as the strip writes it: the clock time, with no zone) inside the
// stretch of `level`. One request at a time, and only the latest wish is asked after it: a drag asks
// for one place at a time. Past either end of the stretch it is that end's memory, with no request.
// When the nearest is the memory already on show, `stay` is called instead.
let seeking = false
let wanted: { at: string; quick: boolean; from: Place | null; level: string; stay?: () => void } | null = null
export async function seek(at: string, quick: boolean, from: Place | null, level = '', stay?: () => void) {
  wanted = { at, quick, from, level, stay }
  levels += 1
  if (seeking) return
  seeking = true
  try {
    for (; wanted;) {
      const now: NonNullable<typeof wanted> = wanted
      const step = steps
      wanted = null
      const strip = await loadStrip(now.level)
      if (!strip) continue
      const found = now.at <= strip.first.at ? strip.first : now.at >= strip.last.at ? strip.last : await whereIs({ p_at: now.at, ...bounds(now.level) })
      if (!found || step !== steps) continue
      if (found.key === now.from?.key) now.stay?.()
      else {
        places.set(found.key, found)
        go(found.key, now.quick ? { quick: true } : { direction: now.from && found.at < now.from.at ? 'older' : 'newer' })
      }
    }
  } finally {
    seeking = false
  }
}

// The old address of a month, and "Other years": the stage opens on the first memory of the month, or
// of the next month that has one, or the newest, with the strip on the month that memory is in.
// False when a request failed.
export async function openMonth(month: string): Promise<boolean> {
  try {
    const row = (await firstFrom(month)) ?? await newestRow()
    // The friend may have left the old address while it was being looked up.
    if (location.pathname !== monthPath(month)) return true
    navigate(row ? memoryPath(row.key, row.local_at.slice(0, 7)) : '/', { replace: true })
    return true
  } catch {
    return false
  }
}

async function newestRow() {
  const { data, error } = await supabase.rpc('timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 1, p_inclusive: false, p_person: null })
  if (error) throw error
  return (data as { key: string; local_at: string }[])[0]
}
