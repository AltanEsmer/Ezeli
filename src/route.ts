import { type MouseEvent, useSyncExternalStore } from 'react'
import type { SearchJump } from './searchMatch.tsx'

// Memory URLs use lasting keys. The host must serve index.html for app routes.
// The root address and an unknown path are the newest memory on the stage; a memory address is that memory.
export type Route = { name: 'home' } | { name: 'timeline'; month: string } | { name: 'memory'; key: string } | { name: 'people' } | { name: 'person'; id: string } | { name: 'search' } | { name: 'photo-import' } | { name: 'globe' } | { name: 'quote-game' }

export const quotePath = '/who-said-it'
// The scope of the friend's own kept memories. A person's lasting id is lowercase letters, digits and
// hyphens and starts with a letter or digit (cli/import/people.ts), so a value with a leading underscore never is one.
export const KEPT = '_kept'
export const globePath = '/globe'
export const monthPath = (month: string) => `/timeline/${month}`
// The level of the strip is part of the address: `?in=2024` is a year, `?in=2024-08` a month, and
// nothing is all years. Anything else reads as nothing. The scope is beside it: `?of=<person id>` is
// one person, nothing is everyone.
export const query = (scope = '', level = '') => {
  const parts = [scope && `of=${encodeURIComponent(scope)}`, level && `in=${level}`].filter(Boolean)
  return parts.length ? `?${parts.join('&')}` : ''
}
export const memoryPath = (key: string, level = '', scope = '') => `/m/${encodeURIComponent(key)}${query(scope, level)}`
export const rootPath = (scope = '', level = '') => `/${query(scope, level)}`
const LEVEL = /^[12]\d{3}(?:-(?:0[1-9]|1[0-2]))?$/
export const readLevel = () => {
  const level = new URLSearchParams(location.search).get('in')
  return level !== null && LEVEL.test(level) ? level : ''
}
// An `in` that is not a level at all (a bad value to drop).
export const badLevel = () => new URLSearchParams(location.search).has('in') && readLevel() === ''
// The scope in the address. The old address of a person (`/p/<id>`) is that person's scope until it is replaced.
export const readScope = () => {
  const old = location.pathname.match(/^\/p\/([^/]+)\/?$/)?.[1]
  try {
    return old ? decodeURIComponent(old) : new URLSearchParams(location.search).get('of') ?? ''
  } catch {
    return old ?? ''
  }
}

export function parse(pathname: string): Route {
  if (pathname === quotePath || pathname === quotePath + '/') return { name: 'quote-game' }
  if (/^\/people\/?$/.test(pathname)) return { name: 'people' }
  if (/^\/search\/?$/.test(pathname)) return { name: 'search' }
  if (/^\/globe\/?$/.test(pathname)) return { name: 'globe' }
  if (/^\/import\/?$/.test(pathname)) return { name: 'photo-import' }
  const month = pathname.match(/^\/timeline\/(\d{4}-(?:0[1-9]|1[0-2]))\/?$/)?.[1]
  if (month) return { name: 'timeline', month }
  const match = pathname.match(/^\/([pm])\/([^/]+)\/?$/)
  if (!match) return { name: 'home' }
  let id = ''
  try {
    id = decodeURIComponent(match[2]!)
  } catch {
    // A malformed key opens the same missing page as an unknown key.
  }
  return match[1] === 'p' ? { name: 'person', id } : { name: 'memory', key: id }
}

history.scrollRestoration = 'manual'

const CHANGED = 'ezeli:route'
// History depth distinguishes in-app navigation from direct links.
const depth = () => (history.state as { depth?: number } | null)?.depth ?? 0

// Store the originating list in history so it survives Earlier and Later.
export type From = { path: string; name?: string; photo?: string }
export const cameFrom = (): From | null => (history.state as { from?: From } | null)?.from ?? null

// A conversation jump lives in this document's history only.
const conversationJumps = new Map<string, SearchJump>()
export const conversationJump = () => conversationJumps.get(history.state?.conversationJump)

// `keep` (with replace) keeps the rest of the entry: the same memory under another address.
export function navigate(path: string, options: { replace?: boolean; keep?: boolean; from?: From; jump?: SearchJump } = {}) {
  const from = options.from ?? (options.replace ? cameFrom() : null)
  const conversationJump = options.jump ? crypto.randomUUID() : undefined
  if (conversationJump) conversationJumps.set(conversationJump, options.jump!)
  // A popup (Ask Ezeli, the jump box) stays open, and its Back step stays, while the stage moves on under it.
  if (options.replace) history.replaceState({ ...(options.keep ? history.state : null), depth: depth(), from, layer: typeof history.state?.layer === 'string' ? history.state.layer : undefined, ...(conversationJump && { conversationJump }) }, '', path)
  else {
    // Only an opaque key goes in browser history. The signed-in screen keeps the camera in memory.
    const globeEntry = path === globePath ? crypto.getRandomValues(new Uint32Array(4)).join('-') : undefined
    history.pushState({ depth: depth() + 1, from, conversationJump, openingPhoto: from?.photo, globeEntry }, '', path)
  }
  window.dispatchEvent(new Event(CHANGED))
}

// The globe opens the viewer once; returning to its memory keeps the stage on the selected photo.
export function takeOpeningPhoto(): string | undefined {
  const state = history.state as { openingPhoto?: string } | null
  const linked = location.hash.match(/^#photo=([0-9a-f-]{36})$/i)?.[1]
  const photo = state?.openingPhoto ?? linked
  if (!photo) return
  const url = location.pathname + location.search + (linked ? '' : location.hash)
  history.replaceState({ ...state, openingPhoto: undefined }, '', url)
  return photo
}

// A viewer layer (`true`), the popup of Ask Ezeli (`'ask'`) or the jump box (`'jump'`) shares the current URL and gets its own Back step.
export type Layer = true | 'ask' | 'jump'
export function pushLayer(layer: Layer = true) {
  history.pushState({ depth: depth() + 1, layer, from: cameFrom(), conversationJump: history.state?.conversationJump }, '')
  window.dispatchEvent(new Event(CHANGED))
}

// The jump box: from another page it first goes to the stage; over the popup of Ask Ezeli it leaves that one first.
export function showJump(onStage: boolean) {
  const push = () => {
    if (!onStage) navigate(rootPath(readScope()))
    pushLayer('jump')
  }
  if (history.state?.layer !== 'ask') return push()
  addEventListener('popstate', push, { once: true })
  history.back()
}

// The memory on show on the stage ('' while there is none): where a person or a level chosen in the jump box is looked for.
let shown = ''
export const viewed = (key: string) => { shown = key }
export const viewing = () => shown

// Discard stale layers after a full reload. The stage may have moved on under the popup: its address stays.
if ((history.state as { layer?: unknown } | null)?.layer) {
  const at = location.pathname + location.search
  addEventListener('popstate', () => navigate(at, { replace: true, keep: true }), { once: true })
  history.back()
}

// A plain click: modified ones are left to the browser.
export const plain = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
export const follow = (path: string, from?: From, jump?: SearchJump) => (event: MouseEvent) => {
  if (!plain(event)) return
  event.preventDefault()
  navigate(path, { from, jump })
}

export function goBack(fallback: string) {
  if (depth() > 0) history.back()
  else navigate(fallback)
}

function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener)
  window.addEventListener(CHANGED, listener)
  return () => {
    window.removeEventListener('popstate', listener)
    window.removeEventListener(CHANGED, listener)
  }
}

const readGlobeEntry = () => (history.state as { globeEntry?: string } | null)?.globeEntry ?? ''
export const useGlobeEntry = () => useSyncExternalStore(subscribe, readGlobeEntry)

export const useLevel = () => useSyncExternalStore(subscribe, readLevel)
export const useLayer = () => useSyncExternalStore(subscribe, () => (history.state as { layer?: Layer } | null)?.layer)
// The line of a jump is part of the entry, so a second line of the same memory is a new one.
export const useJumpId = () => useSyncExternalStore(subscribe, () => (history.state as { conversationJump?: string } | null)?.conversationJump ?? '')
export const useScope = () => useSyncExternalStore(subscribe, readScope)

const read = () => location.pathname
export function useRoute(): Route {
  const pathname = useSyncExternalStore(subscribe, read)
  return parse(pathname)
}
