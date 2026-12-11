import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { fadeMs } from './fade.ts'
import { type Language, formatCount, formatMonth, getLanguage, language, setLanguage, subscribeLanguage, t } from './i18n.ts'
import { usePerson, useStrip } from './memory.ts'
import { useWide } from './photos.tsx'
import { AddMemory } from './AddMemory.tsx'
import { Jump } from './Jump.tsx'
import { Places } from './Places.tsx'
import { KEPT, follow, rootPath, showLayer, useLayer, useScope } from './route.ts'
import type { Person } from './session.ts'
import { supabase } from './supabase.ts'

export function Shell(props: {
  person: Person
  onSignOut: () => void
  onSessionLost: () => void
  screen: string
  stage: boolean
  children: React.ReactNode
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const { person, stage } = props
  const home = rootPath(useScope())
  const layer = useLayer()
  const jump = layer === 'jump'
  // Jump shortcuts may leave compact Ask Ezeli, but never interrupt a reader.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as Element).closest('input, textarea, select, [contenteditable]')
      const asked = event.key === '/' ? !typing && !event.ctrlKey && !event.metaKey && !event.altKey : (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
      if (!asked || event.defaultPrevented) return
      // The browser's own Ctrl+K never runs; over another dialog the key does nothing, and on the open box it closes it.
      if (event.key !== '/') event.preventDefault()
      if (jump) return event.key === '/' ? undefined : history.back()
      if (document.querySelector('[role="dialog"]:not(.ask:not(.reader))')) return
      event.preventDefault()
      showLayer('jump')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [jump])
  return (
    <div className={stage ? 'shell on-stage' : 'shell'}>
      <header className="top">
        <nav aria-label={t.pages}>
          <a className="brand" href={home} onClick={follow(home)}>Ezeli</a>
          {stage && <ArchiveLine />}
          <button className="jump-open" aria-label={t.jump} aria-haspopup="dialog" aria-expanded={jump} onClick={() => showLayer('jump')}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.500 10.500 3 3" /></svg>
            <span>{t.jump}</span>
            <kbd aria-hidden="true">/</kbd>
          </button>
          <button className="menu" aria-label={`${t.menu}: ${person.display_name}`} aria-haspopup="dialog" onClick={() => setMenuOpen(true)}>
            <span className="word">{t.menu}</span>
            <span className="name" lang="tr">{person.display_name}</span>
          </button>
        </nav>
      </header>
      <main key={props.screen} className="content fade-in">{props.children}</main>
      {/* Add memory is always here, so the files chosen and the text typed stay while it is closed. */}
      <AddMemory person={person} stage={stage} onSessionLost={props.onSessionLost} />
      {jump && <Jump stage={stage} onSessionLost={props.onSessionLost} />}
      {layer === 'places' && <Places onSessionLost={props.onSessionLost} />}
      {menuOpen && <Menu person={person} onClose={closeMenu} onSignOut={props.onSignOut} />}
    </div>
  )
}
function ArchiveLine() {
  const scope = useScope()
  const everyone = useStrip()
  const mine = useStrip('', undefined, scope)
  const who = usePerson(scope)
  const count = (n: number) => formatCount(language, n)
  if (!useWide() || !everyone) return null
  if (scope === KEPT) return mine ? <p className="line">{t.keptOf(count(mine.total), count(everyone.total))}</p> : null
  if (scope) return who?.status === 'ready' && mine ? <p className="line">{t.inMemories(count(mine.total), count(everyone.total))}, {t.photosSent(count(who.photos))}</p> : null
  return <p className="line">{t.memoryCount(count(everyone.total))}{t.sinceMonth(formatMonth(language, everyone.first.at.slice(0, 7)))}</p>
}
function Menu(props: { person: Person; onClose: () => void; onSignOut: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<number>(undefined)
  const { onClose } = props
  const leave = useCallback(() => {
    if (timer.current !== undefined) return
    setLeaving(true)
    timer.current = window.setTimeout(onClose, fadeMs())
  }, [onClose])
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeButton.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') return leave()
      if (event.key !== 'Tab' || !card.current) return
      // Keep Tab inside the card while it is open.
      const inside = [...card.current.querySelectorAll<HTMLElement>('button')]
      const first = inside[0]!
      const last = inside[inside.length - 1]!
      if (!card.current.contains(document.activeElement)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus()
    }
  }, [leave])

  return (
    <div className={leaving ? 'leaving' : undefined}>
      <div className="scrim" onClick={leave} />
      <div ref={card} className="sheet" role="dialog" aria-modal="true" aria-label={t.menu}>
        <button ref={closeButton} className="x" aria-label={t.close} onClick={leave}>×</button>
        <small>{t.signedInAs}</small>
        <strong className="who" lang="tr">{props.person.display_name}</strong>
        {props.person.is_owner && <span className="owner">{t.owner}</span>}
        {props.person.is_owner && import.meta.env.VITE_DISCORD_SYNC === '1' && <DiscordSync />}
        <LanguageSwitch />
        <button className="btn" onClick={props.onSignOut}>{t.signOut}</button>
      </div>
    </div>
  )
}
// Serialize language saves; a failure restores the last stored language.
let saving: { stored: Language; wanted: Language } | null = null
async function chooseLanguage(next: Language, failed: () => void) {
  const before = getLanguage()
  setLanguage(next)
  if (saving) {
    saving.wanted = next
    return
  }
  const state = (saving = { stored: before, wanted: next })
  while (state.stored !== state.wanted) {
    const sending = state.wanted
    const { error } = await supabase.rpc('set_my_language', { chosen: sending })
    if (error) {
      setLanguage(state.stored)
      saving = null
      return failed()
    }
    state.stored = sending
  }
  saving = null
}
function DiscordSync() {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const read = useCallback(async (start = false) => {
    const { data, error } = await supabase.rpc('discord_sync', { p_start: start })
    setStatus(error ? 'error' : data ?? 'error')
  }, [])
  useEffect(() => {
    void read()
    const timer = window.setInterval(() => void read(), 4000)
    return () => window.clearInterval(timer)
  }, [read])
  const tr = getLanguage() === 'tr'
  const labels: Record<string, [string, string]> = {
    queued: ['Sırada', 'Queued'], running: ['İçe aktarılıyor…', 'Importing…'],
    done: ['Senkron tamamlandı. Anıları görmek için sayfayı yenile.', 'Sync finished. Reload to see the memories.'],
    failed: ['Senkron tamamlanamadı.', 'Sync failed.'], interrupted: ['Senkron kesildi; çalışanı kontrol et.', 'Sync interrupted; check the worker.'],
    offline: ['Discord çalışanı çevrimdışı.', 'Discord worker is offline.'], error: ['Senkron durumu alınamadı.', 'Could not load sync status.'],
  }
  return <><button className="btn" disabled={busy || !['idle', 'done', 'failed'].includes(status)} onClick={() => {
    setBusy(true); void read(true).finally(() => setBusy(false))
  }}>{tr ? 'Discord’u senkronla' : 'Sync Discord'}</button><small role="status">{labels[status]?.[tr ? 0 : 1]}</small></>
}

function LanguageSwitch() {
  const current = useSyncExternalStore(subscribeLanguage, getLanguage)
  const [failed, setFailed] = useState(false)
  const choose = (next: Language) => {
    if (next === current) return
    setFailed(false)
    void chooseLanguage(next, () => setFailed(true))
  }
  return (
    <div className="lang" role="group" aria-labelledby="lang-title">
      <small id="lang-title">{t.language}</small>
      <div>
        {(['tr', 'en'] as const).map((code) => (
          <button key={code} lang={code} aria-pressed={code === current} onClick={() => choose(code)}>
            {code === 'tr' ? 'Türkçe' : 'English'}
          </button>
        ))}
      </div>
      {failed && <p role="alert" className="failed">{t.saveFailed}</p>}
    </div>
  )
}
