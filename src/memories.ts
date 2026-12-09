import type { SearchMatch } from './searchMatch.tsx'
import { supabase } from './supabase.ts'

// One row of the `timeline` view: a memory with its main photos, in one request.
export type MemoryCard = {
  id: string
  // The memory's lasting key: its address is built from it.
  key: string
  at: string
  // The date as shown: the clock time in the chat's time zone. The timeline's order is this, then the key.
  local_at: string
  timezone: string
  // The month it is in, on the day it was sent in the chat's time zone: 2023-07.
  month: string
  photo_count: number
  comment_count: number
  photos: { thumb: string; width: number; height: number; by: string }[]
  senders: string[]
  // One line of the conversation, as written. Null when the memory has no text.
  line: string | null
  match?: SearchMatch | null
}

// A page of the search: its memories, in order.
export type Chunk = { id: number; memories: MemoryCard[] }

// Photos reach the app through links that stop working after this many seconds. A link is signed
// again when a photo comes back into view after most of that time has passed.
const LINK_SECONDS = 3600
const LINK_REUSE_MS = (LINK_SECONDS - 600) * 1000

const links = new Map<string, { url: string; signedAt: number }>()
const waiting = new Map<string, ((url: string | null) => void)[]>()

// A link for one small photo. Links asked for at about the same time are signed in one request.
export function signedLink(path: string): Promise<string | null> {
  const known = links.get(path)
  if (known && Date.now() - known.signedAt < LINK_REUSE_MS) return Promise.resolve(known.url)
  return new Promise((resolve) => {
    const first = waiting.size === 0
    waiting.set(path, [...(waiting.get(path) ?? []), resolve])
    if (!first) return
    setTimeout(async () => {
      const batch = new Map(waiting)
      waiting.clear()
      const signed = await supabase.storage.from('photos').createSignedUrls([...batch.keys()], LINK_SECONDS)
      const found = new Map<string, string>()
      for (const item of signed.data ?? []) if (item.path && item.signedUrl) found.set(item.path, item.signedUrl)
      for (const [key, resolvers] of batch) {
        const url = found.get(key) ?? null
        if (url) links.set(key, { url, signedAt: Date.now() })
        for (const resolver of resolvers) resolver(url)
      }
    }, 25)
  })
}
