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

type MemoryState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'missing' }
  | { status: 'gone' }
  | { status: 'ready'; memory: MemoryDetail; links: Map<string, string>; otherMonths: string[] }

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

export function useMemory(key: string): { state: MemoryState; reload: () => void; relink: () => Promise<boolean> } {
  const [state, setState] = useState<MemoryState>({ status: 'loading' })
  const fresh = useRef<{ memory: MemoryDetail; response: Promise<boolean> } | null>(null)

  const reload = useCallback(async () => {
    setState({ status: 'loading' })
    const found = await supabase.rpc('memory_detail', { p_key: key })
    if (found.error) return setState({ status: 'failed' })
    const memory = found.data as MemoryDetail | null
    // A missing Memory and an ended session both return null.
    if (!memory) return setState({ status: await sessionGone() ? 'gone' : 'missing' })
    const years = otherYearMonths(memory).catch(() => [])
    const links = await sign(memory)
    if (!links) return setState({ status: 'failed' })
    setState({ status: 'ready', memory, links, otherMonths: [] })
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
