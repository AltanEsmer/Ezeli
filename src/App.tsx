import { Retry } from './Retry.tsx'
import { lazy, Suspense, useEffect, useMemo, useSyncExternalStore } from 'react'
import type { GlobeView } from './globeCamera.ts'
import { GlobeBoundary } from './GlobeUnavailable.tsx'
import { getLanguage, subscribeLanguage, t } from './i18n.ts'
import { Memories } from './Memories.tsx'
import { Notice } from './Notice.tsx'
import { Stage } from './Stage.tsx'
import { PhotoImport } from './PhotoImport.tsx'
import { QuoteGame, type Playthrough } from './QuoteGame.tsx'
import { Search } from './Search.tsx'
import { PeoplePage, PersonPage } from './People.tsx'
import { navigate, useGlobeEntry, useRoute } from './route.ts'
import { type Person, useSession } from './session.ts'
import { Shell } from './Shell.tsx'

const Globe = lazy(() => import('./Globe.tsx'))

export function App() {
  const { session, signOut, reload } = useSession()
  const route = useRoute()
  // Re-renders everything below when the language changes; `t` is read fresh on each render.
  const language = useSyncExternalStore(subscribeLanguage, getLanguage)
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  if (session.status === 'loading') return <main aria-busy="true" aria-label={t.loading} />
  if (session.status === 'in') return <Signed key={session.person.id} person={session.person} onSignOut={signOut} onSessionLost={reload} />
  if (session.status === 'failed') {
    return <Notice as="main" title={t.failedTitle} body={t.failedBody}>
      <Retry onClick={reload} />
    </Notice>
  }
  return session.badLink
    ? <Notice as="main" title={t.badLinkTitle} body={t.badLinkBody} />
    : <Notice as="main" title={t.privateTitle} body={route.name === 'memory' ? t.privateMemoryBody : t.privateBody} />
}

function Signed({ person, onSignOut, onSessionLost }: { person: Person; onSignOut: () => void; onSessionLost: () => void }) {
  const route = useRoute()
  const entry = useGlobeEntry()
  const playthrough = useMemo<Playthrough>(() => ({ guesses: new Map(), reveal: null }), [])
  const globeViews = useMemo(() => new Map<string, GlobeView>(), [])
  // A path the app does not know is the newest memory, and says so in the address bar.
  const unknown = route.name === 'home' && location.pathname !== '/'
  useEffect(() => {
    if (unknown) navigate('/', { replace: true })
  }, [unknown])
  const stage = route.name === 'home' || route.name === 'memory'
  const place = route.name === 'person' ? 'people' : route.name === 'people' || route.name === 'search' || route.name === 'photo-import' || route.name === 'globe' ? route.name : undefined
  const screen = route.name === 'person' ? `p/${route.id}` : route.name === 'timeline' ? route.month : stage ? 'stage' : route.name
  return (
    <Shell
      person={person} onSignOut={onSignOut} place={place} screen={screen} stage={stage}
      photoImport={<PhotoImport person={person} onSessionLost={onSessionLost} />}
    >
      {route.name === 'timeline' && <Memories month={route.month} onSessionLost={onSessionLost} />}
      {stage && <Stage memoryKey={route.name === 'memory' ? route.key : undefined} person={person} onSessionLost={onSessionLost} />}
      {route.name === 'quote-game' && <QuoteGame playthrough={playthrough} onSessionLost={onSessionLost} />}
      {route.name === 'search' && <Search onSessionLost={onSessionLost} />}
      {route.name === 'people' && <PeoplePage onSessionLost={onSessionLost} />}
      {route.name === 'person' && <PersonPage id={route.id} onSessionLost={onSessionLost} />}
      {route.name === 'globe' && (
        <GlobeBoundary key={entry}>
          <Suspense fallback={<div aria-busy="true" aria-label={t.loading} />}>
            <Globe onSessionLost={onSessionLost} entry={entry} views={globeViews} />
          </Suspense>
        </GlobeBoundary>
      )}
    </Shell>
  )
}
