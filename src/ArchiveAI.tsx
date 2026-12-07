import { useEffect, useRef, useState } from 'react'
import { language, t } from './i18n.ts'
import { follow, memoryPath } from './route.ts'
import { supabase } from './supabase.ts'
import './styles/archive-ai.css'

const labels = {
  en: {
    aiWhatIf: 'What if?',
    aiAssistant: 'Archive assistant',
    aiPremise: 'What if? (optional)',
    aiQuestion: 'Ask about your memories',
    aiGenerate: 'Generate story',
    aiAsk: 'Ask',
    aiPhotoSharing: 'Generating sends your premise and the selected photo’s thumbnail to Groq.',
    aiArchiveSharing: 'Asking sends your question and matching archive excerpts with author names to Groq.',
    aiWait: (seconds: string) => `AI is busy. Try again in ${seconds}s.`,
    aiSources: 'Sources',
    aiSource: (n: string) => `Open source memory ${n}`,
  },
  tr: {
    aiWhatIf: 'Ya öyle olsaydı?',
    aiAssistant: 'Ezeli Asistanı',
    aiPremise: 'Ya … olsaydı? (isteğe bağlı)',
    aiQuestion: 'Anılar hakkında soru sor',
    aiGenerate: 'Hikâye üret',
    aiAsk: 'Sor',
    aiPhotoSharing: 'Hikâye üretirken varsayımın ve seçili fotoğrafın küçük resmi Groq’a gönderilir.',
    aiArchiveSharing: 'Soru sorduğunda sorun ve eşleşen arşiv alıntıları, yazar adlarıyla birlikte Groq’a gönderilir.',
    aiWait: (seconds: string) => `Yapay zekâ meşgul. ${seconds} sn sonra tekrar dene.`,
    aiSources: 'Kaynaklar',
    aiSource: (n: string) => `${n}. kaynak anıyı aç`,
  },
}

type Story = { photoId: string; title: string; story: string }
type Answer = { answer: string; sourceMemoryKeys: string[] }
type Result = Story | Answer
type State = { status: 'idle' | 'pending' | 'failed' | 'limited' } | { status: 'ready'; result: Result }

// The provider budget is shared by the assistant and What if.
let retryAt = 0

function resetFrom(response: Response) {
  const value = response.headers.get('Retry-After')
  const now = Date.now()
  if (!value) return now + 60_000
  const time = /^\d+$/.test(value) ? now + Number(value) * 1_000 : Date.parse(value)
  return Number.isFinite(time) ? Math.max(now + 1_000, time) : now + 60_000
}

function validResult(value: Result | null, photoId: string | undefined): value is Result {
  if (!value || typeof value !== 'object') return false
  if (photoId) return 'photoId' in value && value.photoId === photoId && typeof value.title === 'string' && typeof value.story === 'string'
  return 'answer' in value && typeof value.answer === 'string' && Array.isArray(value.sourceMemoryKeys) &&
    value.sourceMemoryKeys.every((key) => typeof key === 'string' && key.length > 0)
}

type Props = { photoId?: string; onSessionLost: () => void }

export default function ArchiveAI(props: Props) {
  const copy = labels[language]
  return (
    <details className="archive-ai">
      <summary>{props.photoId ? copy.aiWhatIf : copy.aiAssistant}</summary>
      <AIForm key={props.photoId} {...props} />
    </details>
  )
}

function AIForm({ photoId, onSessionLost }: Props) {
  const copy = labels[language]
  const [question, setQuestion] = useState('')
  const [now, setNow] = useState(Date.now)
  const [state, setState] = useState<State>({ status: 'idle' })
  const request = useRef<AbortController | null>(null)
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1_000))
  const waiting = remaining > 0
  useEffect(() => {
    if (!waiting) return
    const clock = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(clock)
  }, [waiting])
  useEffect(() => () => request.current?.abort(), [])

  const run = async () => {
    if (request.current) return
    const prompt = question.trim()
    if (!photoId && !prompt) return
    if (Date.now() < retryAt) {
      setNow(Date.now())
      setState({ status: 'limited' })
      return
    }
    const controller = (request.current = new AbortController())
    setState({ status: 'pending' })
    const { data, error, response } = await supabase.functions.invoke<Result>(
      photoId ? 'what-if' : 'archive-assistant',
      { body: photoId ? { photoId, question: prompt || undefined } : { question: prompt }, signal: controller.signal, timeout: 65_000 },
    )
    if (controller.signal.aborted) return
    request.current = null
    if (response?.status === 401) {
      setState({ status: 'failed' })
      return onSessionLost()
    }
    if (response?.status === 429) {
      retryAt = resetFrom(response)
      setNow(Date.now())
      setState({ status: 'limited' })
    } else {
      setState(!error && validResult(data, photoId) ? { status: 'ready', result: data } : { status: 'failed' })
    }
  }

  return (
    <>
      <form onSubmit={(event) => { event.preventDefault(); void run() }}>
        <label>
          {photoId ? copy.aiPremise : copy.aiQuestion}
          <textarea maxLength={500} required={!photoId} value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>
        <p>{photoId ? copy.aiPhotoSharing : copy.aiArchiveSharing}</p>
        <button className="btn" disabled={waiting || state.status === 'pending'}>
          {state.status === 'failed' || state.status === 'limited' ? t.retry : photoId ? copy.aiGenerate : copy.aiAsk}
        </button>
      </form>
      {waiting && <p role="status">{copy.aiWait(String(remaining))}</p>}
      {state.status === 'pending' && <p role="status">{t.loading}</p>}
      {state.status === 'failed' && <p role="alert">{t.failedTitle}</p>}
      {state.status === 'ready' && (
        <div className="archive-ai-result" aria-live="polite">
          {'story' in state.result ? (
            <><h2 lang="tr">{state.result.title}</h2><p lang="tr">{state.result.story}</p></>
          ) : (
            <>
              <p lang="tr">{state.result.answer}</p>
              {state.result.sourceMemoryKeys.length > 0 && (
                <ul aria-label={copy.aiSources}>
                  {state.result.sourceMemoryKeys.map((key, index) => {
                    const path = memoryPath(key)
                    return <li key={key}><a href={path} onClick={follow(path)}>{copy.aiSource(String(index + 1))}</a></li>
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
