import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { language } from './i18n.ts'
import { KEPT, memoryPath, monthPath, navigate, parse, readLevel, readScope, rootPath } from './route.ts'
import type { SearchJump } from './searchMatch.tsx'
import { sessionGone } from './session.ts'
import { supabase } from './supabase.ts'

export type MemoryDetail = {
  at: string
  chat_name: string
  place?: string | null
  related?: { key: string; at: string; chat_name: string; place: string | null; timezone: string; reason: 'same_chat' | 'same_place' | 'nearby_photos' }[]
  timezone: string
  kept: boolean
  photos: { message: string; by_id: string | null; view: string; thumb: string; width: number; height: number; by: string }[]
  messages: { id: string; by: string; by_id: string | null; at: string; text: string; clip?: string | null; kind: 'photo' | 'video' | 'gif' | 'voice' | 'document' | 'media' | null }[]
  before: string | null
  after: string | null
}

type Found =
  | { status: 'ready'; memory: MemoryDetail; links: Map<string, string>; years: Promise<string[]> }
  | { status: 'failed' | 'missing' | 'gone' }

// `key` says which memory a ready state is for, and `scope` which scope its neighbours (`before` and
// `after`) are in: the stage keeps showing the last ready memory while the next one loads, so a step
// never blinks through an empty screen.
type MemoryState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'missing' }
  | { status: 'gone' }
  | { status: 'ready'; key: string; scope: string; memory: MemoryDetail; links: Map<string, string>; otherMonths: string[] }

// Photos and clips reach the app through links that stop working after this many seconds.
export const LINK_SECONDS = 3600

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

// The same month of other years that hold a memory of the scope, newest first.
async function otherYearMonths({ at, timezone }: MemoryDetail, scope: string): Promise<string[]> {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit' }).formatToParts(new Date(at))
  const year = parts.find(({ type }) => type === 'year')!.value.padStart(4, '0')
  const month = parts.find(({ type }) => type === 'month')!.value
  const months = Object.keys((await loadStrip('', scope))?.months ?? {})
  return months.filter((each) => each.endsWith(`-${month}`) && each !== `${year}-${month}`).sort().reverse()
}

async function fetchMemory(key: string, scope: string): Promise<Found> {
  const found = await supabase.rpc('memory_detail', { p_key: key, p_person: scope || null })
  if (found.error) return { status: 'failed' }
  const memory = found.data as MemoryDetail | null
  // A missing Memory and an ended session both return null.
  if (!memory) return { status: (await sessionGone()) ? 'gone' : 'missing' }
  const years = otherYearMonths(memory, scope).catch(() => [])
  const links = await sign(memory)
  return links ? { status: 'ready', memory, links, years } : { status: 'failed' }
}

// The memory on show and its two neighbours are kept, so a step shows at once and a step back asks
// for nothing. Only a memory that loaded is kept, for five minutes (its signed links last an hour).
// A memory is kept for its scope: its neighbours are not the same in another.
const KEPT_MS = 5 * 60_000
const kept = new Map<string, { at: number; found: Promise<Found> }>()
const keptId = (key: string, scope: string) => `${scope}|${key}`

function load(key: string, scope: string): Promise<Found> {
  const id = keptId(key, scope)
  const entry = kept.get(id)
  if (entry && Date.now() - entry.at < KEPT_MS) return entry.found
  const found = fetchMemory(key, scope)
  kept.set(id, { at: Date.now(), found })
  void found.then((result) => {
    if (result.status !== 'ready' && kept.get(id)?.found === found) kept.delete(id)
  })
  return found
}

// Fetches the neighbours of the memory on show ahead, with their first photo, and forgets the rest.
export function prefetch(shown: string, neighbours: (string | null)[], scope: string) {
  const ids = [shown, ...neighbours].map((key) => key && keptId(key, scope))
  for (const id of kept.keys()) if (!ids.includes(id)) kept.delete(id)
  for (const key of neighbours) {
    if (key) void load(key, scope).then((result) => {
      const link = result.status === 'ready' ? result.links.get(result.memory.photos[0]?.view ?? '') : undefined
      if (link) new Image().src = link
    })
  }
}

// The newest memory, for the root address. `null` is an archive with no memory yet.
// `gone` is an ended session: it also finds no memory, so it is asked about before saying so.
type Newest = { key: string | null | undefined; failed: boolean; gone: boolean }
const NO_NEWEST: Newest = { key: undefined, failed: false, gone: false }

export function useNewest(wanted: boolean, scope: string): Newest & { retry: () => void } {
  const [state, setState] = useState(NO_NEWEST)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!wanted) return
    let stale = false
    void supabase.rpc('timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 1, p_inclusive: false, p_person: scope || null }).then(async (found) => {
      const key = found.error ? undefined : (found.data as { key: string }[])[0]?.key ?? null
      const gone = !key && (await sessionGone())
      if (!stale) setState({ key, failed: !!found.error && !gone, gone })
    })
    return () => { stale = true }
  }, [wanted, attempt, scope])
  return { ...state, retry: () => { setState(NO_NEWEST); setAttempt((n) => n + 1) } }
}

export function useMemory(key: string | null, scope: string): { state: MemoryState; reload: () => void; relink: () => Promise<boolean> } {
  const [state, setState] = useState<MemoryState>({ status: 'loading' })
  const fresh = useRef<{ memory: MemoryDetail; response: Promise<boolean> } | null>(null)
  const latest = useRef(keptId(key ?? '', scope))
  latest.current = keptId(key ?? '', scope)

  const reload = useCallback(async () => {
    if (key === null) return
    // A memory already on show stays until the next one is ready.
    setState((now) => (now.status === 'ready' ? now : { status: 'loading' }))
    const found = await load(key, scope)
    if (latest.current !== keptId(key, scope)) return
    if (found.status !== 'ready') return setState({ status: found.status })
    const { memory, links, years } = found
    setState({ status: 'ready', key, scope, memory, links, otherMonths: [] })
    void years.then((otherMonths) => setState((current) => current.status === 'ready' && current.memory === memory
      ? { ...current, otherMonths } : current))
  }, [key, scope])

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

// Where a memory is among those of a scope, in the order the arrows step through. The stage and the
// strip ask only here for counts and places.
export type Place = { key: string; at: string; position: number }
// One memory of a stretch that holds few enough for a dot each. `photo` is a path in the private bucket.
export type Dot = { key: string; at: string; photo: string | null; line: string | null; place: string | null; kept: boolean }
// What a stretch holds, in a scope. `total` is all the memories of the scope; `first` and `last` are the
// ends of the stretch; `memories` is there only when the stretch holds 80 or fewer, and `links` signs
// their photos. A longer stretch has `marks` instead: when the friend's kept memories in it are.
export type Strip = {
  total: number; first: Place; last: Place; from: string; to: string; counts: number[]
  years: Record<string, number>; months: Record<string, number>; memories?: Dot[]; marks?: string[]; links?: Map<string, string>
}

// The scope is everyone (''), one person (their lasting id) or the friend's own kept memories (KEPT). What the strip shows is a level: '' for
// all years, '2024' for a year, '2024-08' for a month. Each scope and level keeps its own counts for
// five minutes and shares them with everyone who shows them, so a count made for one scope is never
// shown for another. The places learned go with the counts of all years of their scope (a place does
// not depend on the level), as an import or a hidden memory changes both. `shown` is the last answer of
// each: missing until the first one, null when the request failed or the scope holds nothing.
const counted = new Map<string, { at: number; found: Promise<Strip | null> }>()
const shown = new Map<string, Strip | null>()
const watching = new Set<() => void>()
const places = new Map<string, Place>()
const stripId = (level: string, scope: string) => `${scope}|${level}`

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

function loadStrip(level: string, scope: string): Promise<Strip | null> {
  const id = stripId(level, scope)
  const entry = counted.get(id)
  if (entry && Date.now() - entry.at < KEPT_MS) return entry.found
  if (!level) places.clear()
  const found = Promise.resolve(supabase.rpc('timeline_strip', { ...bounds(level), p_slices: slices(level), p_person: scope || null })).then(({ data, error }) => {
    const strip = error || !(data as Strip | null)?.total || !(data as Strip).first ? null : (data as Strip)
    if (counted.get(id)?.found !== found) return strip
    // A failed request is asked again the next time a memory is opened.
    if (!strip) counted.delete(id)
    shown.set(id, strip)
    tell()
    // The small photos of the dots are signed in one request, after the strip is drawn.
    const paths = [...new Set(strip?.memories?.flatMap((dot) => dot.photo ?? []))]
    if (paths.length) {
      void supabase.storage.from('photos').createSignedUrls(paths, LINK_SECONDS).then(({ data: signed }) => {
        if (counted.get(id)?.found !== found || !signed) return
        shown.set(id, { ...(shown.get(id) ?? strip!), links: new Map(signed.flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])) })
        tell()
      })
    }
    return strip
  })
  counted.set(id, { at: Date.now(), found })
  return found
}

const watch = (listener: () => void) => {
  watching.add(listener)
  return () => { watching.delete(listener) }
}

// The strip of a level in a scope. `shownKey` is the memory on show: each new memory asks for the
// counts again once they are five minutes old.
export function useStrip(level = '', shownKey?: string, scope = ''): Strip | null | undefined {
  useEffect(() => { void loadStrip(level, scope) }, [level, shownKey, scope])
  return useSyncExternalStore(watch, () => shown.get(stripId(level, scope)))
}

// Null is a scope that holds nothing; a request that failed is `undefined`.
async function whereIs(args: { p_key: string } | { p_at: string; p_from?: string; p_to?: string }, scope: string): Promise<Place | null | undefined> {
  const { data, error } = await supabase.rpc('timeline_place', { ...args, p_person: scope || null })
  if (error) return undefined
  const place = data as Place | null
  if (place) places.set(`${scope}|${place.key}`, place)
  return place
}

// The place of the memory on show in its scope. The last one stays until the new one is known, but not
// into another scope; when it cannot be found there is none, so the count and the marker never stay on
// another memory. When the memory is not in the scope, the scope's nearest older memory is opened
// instead (or its oldest: the database says which), and when the scope holds nothing at all, its root
// address, which says so. Each new memory also asks for the counts of all years again once they are
// five minutes old.
export function usePlace(key: string, scope: string): Place | null {
  const [found, setFound] = useState<{ scope: string; place: Place | null }>({ scope, place: null })
  useEffect(() => {
    void loadStrip('', scope)
    const known = places.get(`${scope}|${key}`)
    if (known) return setFound({ scope, place: known })
    let stale = false
    void whereIs({ p_key: key }, scope).then((place) => {
      if (stale) return
      if (place && place.key !== key) return open(place.key, {}, undefined, scope)
      if (place === null && scope && location.pathname !== '/') return navigate(rootPath(scope), { replace: true })
      setFound({ scope, place: place ?? null })
    })
    return () => { stale = true }
  }, [key, scope])
  return found.scope === scope ? found.place : null
}

// The people of the group by name, for the scope buttons. Nothing but a name and a lasting id.
export function usePeople(): { id: string; name: string }[] {
  const [people, setPeople] = useState<{ id: string; name: string }[]>([])
  useEffect(() => {
    let stale = false
    void Promise.resolve(supabase.rpc('people_page')).then(({ data }) => {
      if (!stale && Array.isArray(data)) setPeople(data.map(({ id, name }: { id: string; name: string }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, language)))
    })
    return () => { stale = true }
  }, [])
  return people
}

// What the person page read: the name and how many photos the person sent. `gone` is an ended session
// (it also finds nobody), `missing` a person who is not there.
type Who = { status: 'loading' | 'failed' | 'missing' | 'gone' } | { status: 'ready'; name: string; photos: number }
const known = new Map<string, { at: number; found: Promise<Who> }>()

function whoIs(scope: string): Promise<Who> {
  const entry = known.get(scope)
  if (entry && Date.now() - entry.at < KEPT_MS) return entry.found
  const found = Promise.resolve(supabase.rpc('person_page', { p_person: scope })).then(async ({ data, error }): Promise<Who> => {
    if (error) return { status: 'failed' }
    if (!data) return { status: (await sessionGone()) ? 'gone' : 'missing' }
    return { status: 'ready', name: data.name, photos: data.photo_count }
  })
  known.set(scope, { at: Date.now(), found })
  void found.then((who) => { if (who.status !== 'ready' && known.get(scope)?.found === found) known.delete(scope) })
  return found
}

// The person of a scope, or null for everyone and for the kept memories. The stage and the header share one request.
export function usePerson(scope: string): Who | null {
  const [who, setWho] = useState<{ scope: string; who: Who } | null>(null)
  const person = !!scope && scope !== KEPT
  useEffect(() => {
    if (!person) return
    let stale = false
    void whoIs(scope).then((found) => { if (!stale) setWho({ scope, who: found }) })
    return () => { stale = true }
  }, [scope, person])
  return !person ? null : who?.scope === scope ? who.who : { status: 'loading' }
}

// Keep. What the friend chose for a memory shows at once (`wished`) and stays until the page is left;
// the saves go one after another for each memory (`writing`), so the last press is what ends up stored.
// A save that fails puts the choice back, and `keepFailed` names the memory so the stage can say so.
const wished = new Map<string, boolean>()
const writing = new Map<string, Promise<void>>()
const memoryIds = new Map<string, string>()
let keepFailed: string | null = null

export const useKept = (key: string, stored?: boolean) => useSyncExternalStore(watch, () => wished.get(key) ?? stored)
export const useKeepFailed = (key: string) => useSyncExternalStore(watch, () => keepFailed === key)

// Adds or removes the keep. A keep that is already there counts as saved.
async function writeKeep(key: string, on: boolean): Promise<boolean> {
  const id = memoryIds.get(key) ?? (await supabase.from('memories').select('id').eq('key', key).maybeSingle()).data?.id
  if (!id) return false
  memoryIds.set(key, id)
  const { error } = on ? await supabase.from('keeps').insert({ memory_id: id }) : await supabase.from('keeps').delete().eq('memory_id', id)
  return !error || error.code === '23505'
}

// Shows a keep on the strips of the scope on show: the dot of the memory is filled, or a mark is added
// or taken away at its date (`at`, the clock time the strip uses).
function markKept(key: string, at: string, on: boolean) {
  const scope = readScope()
  for (const [id, strip] of shown) {
    if (!strip || !id.startsWith(`${scope}|`)) continue
    const inside = time(at) >= time(strip.from) && time(at) < time(strip.to)
    const others = strip.marks?.filter((mark) => Math.abs(time(mark) - time(at)) >= 1000)
    shown.set(id, { ...strip, memories: strip.memories?.map((dot) => (dot.key === key ? { ...dot, kept: on } : dot)), marks: others && (on && inside ? [...others, at].sort() : others) })
  }
  tell()
}
const time = (at: string) => Date.parse(`${at}Z`)

// After a keep is saved, every count is asked for again, as its dots and marks may be out of date (a
// scope chosen while the save was on its way, or an answer that was read before it): the ones on show
// now, the others the next time they are shown. So is everything about the Kept scope.
function recount() {
  counted.clear()
  for (const cache of [kept, places]) for (const id of [...cache.keys()]) if (id.startsWith(`${KEPT}|`)) cache.delete(id)
  for (const level of new Set(['', readLevel()])) void loadStrip(level, readScope())
}

// A memory the friend added: what was counted or loaded before may not hold it, so all of it is asked for again,
// and the stage goes to it in Everyone, with all years on show (`show`: not when the friend is somewhere else by now).
export function added(key: string, show: boolean) {
  kept.clear()
  if (show) open(key, {}, '', '')
  recount()
}

// A press on Keep: the new state shows at once, then it is saved. `from` is what was stored before the
// press. When the last kept memory is let go inside the Kept scope, the stage leaves to Everyone with
// the same memory on show.
export async function setKept(key: string, at: string, on: boolean, from: boolean, onLost: () => void) {
  keepFailed = null
  wished.set(key, on)
  markKept(key, at, on)
  if (writing.has(key)) return
  let stored = from
  const save = (async () => {
    for (let want = wished.get(key); want !== undefined && want !== stored; want = wished.get(key)) {
      if (!(await writeKeep(key, want).catch(() => false))) {
        keepFailed = key
        if (wished.has(key)) wished.set(key, stored)
        markKept(key, at, stored)
        if (await sessionGone()) onLost()
        break
      }
      stored = want
    }
  })().finally(() => {
    writing.delete(key)
    recount()
  })
  writing.set(key, save)
  await save
  if (readScope() === KEPT && !stored && !(await loadStrip('', KEPT))) await chooseScope('', key)
}

// The clock time of a memory as the strip writes it (the chat's own time, no zone).
export const clock = ({ at, timezone }: { at: string; timezone: string }) => new Date(at).toLocaleString('sv-SE', { timeZone: timezone }).replace(' ', 'T')

// Ask Ezeli. A memory an answer used, for its chip: the date, the zone it is shown in and a small photo.
// It is the memory's own load, so pressing the chip opens it at once. Null when it cannot be loaded.
export type Source = { key: string; at: string; timezone: string; photo?: string }
export async function loadSource(key: string): Promise<Source | null> {
  const found = await load(key, '')
  if (found.status !== 'ready') return null
  const { memory, links } = found
  return { key, at: memory.at, timezone: memory.timezone, photo: links.get(memory.photos[0]!.thumb) }
}

// The sources of the answer on show are marked on the strip at their dates (clock times).
let sources: string[] = []
export const showSources = (list: Source[]) => { sources = list.map(clock); tell() }
export const useSources = () => useSyncExternalStore(watch, () => sources)

// Where the photos of a memory were taken, by the memory's key (the small globe of the stage asks once).
export const taken = new Map<string, { message_id: string; latitude: number; longitude: number }[]>()

// Nothing learned for one person is shown to the next: when another person is signed in, all of it goes.
let current = ''
export function forPerson(id: string) {
  if (id === current) return
  current = id
  for (const each of [counted, shown, places, kept, wished, memoryIds, taken]) each.clear()
  keepFailed = null
  sources = []
}

// A move to another memory: which way it went (the stage slides in from there), or `quick` (a drag:
// a short change that does not slide), `jump` (a line of the jump box: its words are marked) or `photo` (the photo of Places it opens on). Every move replaces the history entry, so Back leaves the stage.
type Move = { direction?: 'older' | 'newer'; quick?: boolean; jump?: SearchJump; photo?: string }
let moved: (Move & { to: string }) | null = null
export const movedTo = (key: string) => (moved?.to === key ? moved : null)
// Leaving the stage forgets the last move: a memory opened again later does not slide.
export const forgetMove = () => { moved = null }

function go(key: string, how: Move, level = readLevel(), scope = readScope()) {
  moved = { to: key, ...how }
  navigate(memoryPath(key, level, scope), { replace: true, jump: how.jump, photo: how.photo })
}

// A step to a known memory. It wins over a place that is still being looked for (`steps` counts them).
let steps = 0
export function open(key: string, how: Move = {}, level?: string, scope?: string) {
  steps += 1
  wanted = null
  keepFailed = null
  go(key, how, level, scope)
}

// Play pressed at the newest memory starts again from the oldest (the same path the older arrow ends at:
// the oldest of the scope). False when it could not be found or is the one on show.
export async function openOldest(shown?: string): Promise<boolean> {
  const first = (await loadStrip('', readScope()))?.first.key
  if (!first || first === shown) return false
  open(first, { direction: 'older' })
  return true
}

// Another scope, replacing the history entry: everyone or a person (their lasting id). The memory on
// show stays when the scope holds it; when not, the nearest older memory of the scope opens, or the
// oldest of it. With no memory on show (`key` missing), or a person who is in none, it is the root
// address of the scope. The last press wins (`choices`), a step made after it wins over it, and a
// request that failed changes nothing. The Kept scope with nothing kept changes nothing too, and says
// so: 'none'.
let choices = 0
export async function chooseScope(scope: string, key?: string): Promise<'none' | undefined> {
  const turn = (choices += 1)
  const step = steps
  // A keep that is still being saved is in the Kept scope once it is.
  if (scope === KEPT) await Promise.all(writing.values())
  const found = scope && key ? await whereIs({ p_key: key }, scope) : { key }
  if (turn !== choices || step !== steps || found === undefined) return
  if (scope === KEPT && found === null) return 'none'
  if (found?.key) open(found.key, {}, undefined, scope)
  else navigate(rootPath(scope, readLevel()), { replace: true })
}

export function setLevel(level: string) {
  const params = new URLSearchParams(location.search)
  if (level) params.set('in', level)
  else params.delete('in')
  navigate(location.pathname + (params.size ? `?${params}` : '') + location.hash, { replace: true, keep: true })
}

// The first memory of the scope at or after the start of a stretch (a level), if any. Throws when the
// request fails.
async function firstFrom(level: string, scope: string): Promise<{ key: string; local_at: string } | undefined> {
  const start = `${level}${level.length === 4 ? '-01' : ''}-01T00:00:00`
  const { data, error } = await supabase.rpc('timeline_page', { p_newer: true, p_at: start, p_key: '', p_limit: 1, p_inclusive: true, p_person: scope || null })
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
  const scope = readScope()
  const late = () => turn !== levels || step !== steps
  const from = places.get(`${scope}|${key}`) ?? await whereIs({ p_key: key }, scope)
  if (late()) return
  if (!level || from?.at.startsWith(level)) return setLevel(level)
  const first = await firstFrom(level, scope).catch(() => undefined)
  if (!first?.local_at.startsWith(level) || late()) return
  open(first.key, { direction: from && first.local_at < from.at ? 'older' : 'newer' }, level)
}

// A link on the stage to another memory keeps the level: the strip follows the memory to its stretch.
export const follows = (key: string) => { moved = { to: key } }

// Opens the memory of the scope nearest a moment (as the strip writes it: the clock time, with no zone)
// inside the stretch of `level`. One request at a time, and only the latest wish is asked after it: a
// drag asks for one place at a time. Past either end of the stretch it is that end's memory, with no
// request. When the nearest is the memory already on show, `stay` is called instead.
let seeking = false
let wanted: { at: string; quick: boolean; from: Place | null; level: string; scope: string; stay?: () => void } | null = null
export async function seek(at: string, quick: boolean, from: Place | null, level = '', stay?: () => void) {
  wanted = { at, quick, from, level, scope: readScope(), stay }
  levels += 1
  if (seeking) return
  seeking = true
  try {
    for (; wanted;) {
      const now: NonNullable<typeof wanted> = wanted
      const step = steps
      wanted = null
      const strip = await loadStrip(now.level, now.scope)
      if (!strip) continue
      const found = now.at <= strip.first.at ? strip.first : now.at >= strip.last.at ? strip.last : await whereIs({ p_at: now.at, ...bounds(now.level) }, now.scope)
      if (!found || step !== steps) continue
      // The memory on show is the address's: `from` is the caller's, and can be one step behind a fast second key.
      const shown = parse(location.pathname)
      if (found.key === (shown.name === 'memory' ? shown.key : now.from?.key)) now.stay?.()
      else {
        places.set(`${now.scope}|${found.key}`, found)
        go(found.key, now.quick ? { quick: true } : { direction: now.from && found.at < now.from.at ? 'older' : 'newer' }, undefined, now.scope)
      }
    }
  } finally {
    seeking = false
  }
}

// The old address of a month, and "Other years": the stage opens on the first memory of the month, or
// of the next month that has one, or the newest, in the scope in the address, with the strip on the
// month that memory is in. False when a request failed.
export async function openMonth(month: string): Promise<boolean> {
  const scope = readScope()
  try {
    const row = (await firstFrom(month, scope)) ?? await newestRow(scope)
    // The friend may have left the old address while it was being looked up.
    if (location.pathname !== monthPath(month)) return true
    navigate(row ? memoryPath(row.key, row.local_at.slice(0, 7), scope) : rootPath(scope), { replace: true })
    return true
  } catch {
    return false
  }
}

async function newestRow(scope: string) {
  const { data, error } = await supabase.rpc('timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 1, p_inclusive: false, p_person: scope || null })
  if (error) throw error
  return (data as { key: string; local_at: string }[])[0]
}
