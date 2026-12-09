import { type RefObject, useEffect, useState, useSyncExternalStore } from 'react'
import { t } from './i18n.ts'
import { supabase } from './supabase.ts'

// Photos reach the app through links that stop working after this many seconds. A link is signed
// again when a photo comes back into view after most of that time has passed.
const LINK_SECONDS = 3600
const LINK_REUSE_MS = (LINK_SECONDS - 600) * 1000

const links = new Map<string, { url: string; signedAt: number }>()
const waiting = new Map<string, ((url: string | null) => void)[]>()

// A link for one small photo. Links asked for at about the same time are signed in one request.
function signedLink(path: string): Promise<string | null> {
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

export function Shot({ url, alt = '', ratio }: { url: string | null | undefined; alt?: string; ratio: number }) {
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const broken = url != null && failed === url
  return (
    <div className="shot" style={{ aspectRatio: ratio }}>
      {url && !broken && (
        <img
          src={url}
          alt={alt}
          decoding="async"
          className={loaded === url ? 'on' : undefined}
          ref={(img) => {
            if (img?.complete && img.naturalWidth) setLoaded(url)
          }}
          onLoad={() => setLoaded(url)}
          onError={() => setFailed(url)}
        />
      )}
      {broken && alt && <span className="miss">{t.photoGone}</span>}
    </div>
  )
}

export function useLinks(paths: string[]): (string | null | undefined)[] {
  const key = paths.join('\n')
  const [urls, setUrls] = useState<{ key: string; urls: (string | null)[] }>({ key: '', urls: [] })
  useEffect(() => {
    if (!key) return setUrls({ key: '', urls: [] })
    let stale = false
    void Promise.all(key.split('\n').map(signedLink)).then((signed) => {
      if (!stale) setUrls({ key, urls: signed })
    })
    return () => {
      stale = true
    }
  }, [key])
  return urls.key === key ? urls.urls : []
}

// Match the stylesheets’ 900px breakpoint to choose the visible photo count.
const wideQuery = typeof matchMedia === 'function' ? matchMedia('(min-width: 900px)') : undefined
export const useWide = () =>
  useSyncExternalStore(
    (listen) => {
      wideQuery?.addEventListener('change', listen)
      return () => wideQuery?.removeEventListener('change', listen)
    },
    () => wideQuery?.matches ?? false,
  )

export function useWidth(element: HTMLElement | null): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!element) return setWidth(0)
    const measure = () => setWidth(element.clientWidth)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    return () => watch.disconnect()
  }, [element])
  return width
}

let observer: IntersectionObserver | undefined
const listeners = new WeakMap<Element, (near: boolean) => void>()
export function useNear(ref: RefObject<Element | null>, initial = false): boolean {
  const [near, setNear] = useState(initial)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting)
      },
      { rootMargin: '1500px 0px' },
    )
    listeners.set(element, setNear)
    observer.observe(element)
    return () => {
      observer?.unobserve(element)
      listeners.delete(element)
    }
  }, [ref])
  return near
}
