import { useEffect, useLayoutEffect, useState } from 'react'
import { formatDate, language, t } from './i18n.ts'
import { follow, memoryPath, timelinePath } from './route.ts'
import { supabase } from './supabase.ts'
import './styles/constellation.css'

type Cover = { memory: string; item: string; at: string; timezone: string; chat: string; by: string; path: string }

export function Constellation({ onSessionLost }: { onSessionLost: () => void }) {
  const [state, setState] = useState<(Cover & { url: string }) | 'loading' | 'empty' | 'failed'>('loading')
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])
  useEffect(() => {
    let active = true
    void (async () => {
      const result = await supabase.rpc('constellation_home')
      if (!active) return
      if (result.error) return setState('failed')
      if (result.data === null) return onSessionLost()
      const photo = (result.data as { featured: Cover | null }).featured
      if (!photo) return setState('empty')
      const signed = await supabase.storage.from('photos').createSignedUrl(photo.path, 3600)
      if (active) setState(signed.data ? { ...photo, url: signed.data.signedUrl } : 'failed')
    })()
    return () => { active = false }
  }, [onSessionLost])

  const cover = typeof state === 'object' ? state : null
  const path = cover ? memoryPath(cover.memory) : ''
  return (
    <section className="constellation">
      <div className="constellation-heading">
        <h1>{t.constellationFirst}{' '}<em>{t.constellationSecond}</em></h1>
        <a className="btn constellation-archive" href={timelinePath} onClick={follow(timelinePath)}>
          {t.allMemories} <span aria-hidden="true">↗</span>
        </a>
      </div>
      <div className="constellation-stage">
        {cover ? (
          <a className="constellation-cover" href={path} aria-label={t.openMemory} onClick={follow(path, { path: '/', photo: cover.item })}>
            <img src={cover.url} alt={t.photoBy(cover.by)} onError={() => setState('failed')} />
            <div className="constellation-caption">
              <div><time dateTime={cover.at}>{formatDate(language, cover.at, cover.timezone)}</time><strong>{cover.chat}</strong></div>
              <span className="constellation-open">{t.openMemory} <span aria-hidden="true">↗</span></span>
            </div>
          </a>
        ) : (
          <p className="constellation-empty" role="status">{state === 'loading' ? t.loading : state === 'failed' ? t.failedTitle : t.constellationEmpty}</p>
        )}
      </div>
    </section>
  )
}
