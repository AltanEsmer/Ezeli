import { useEffect, useReducer, useState } from 'react'
import { t } from './i18n.ts'
import { Retry } from './Retry.tsx'
import { follow, memoryPath, quotePath } from './route.ts'
import { supabase } from './supabase.ts'

type Choice = { id: string; name: string }
type Question = { play: string; id: string; quote: string; memory: string; author: string; choices: Choice[] }
export type Playthrough = { guesses: Map<string, string>; reveal: string | null }
function named(label: (name: string) => string, name: string) {
  const [before, after] = label('\0').split('\0')
  return <>{before}<span lang="tr">{name}</span>{after}</>
}
export function QuoteGame({ playthrough, onSessionLost }: { playthrough: Playthrough; onSessionLost: () => void }) {
  const [response, setResponse] = useState<{ request: number; questions: Question[] | false }>()
  const [requestNumber, refresh] = useReducer((n: number) => n + 1, 0)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const request = new AbortController()
    void supabase.rpc('quote_questions').abortSignal(request.signal).then(({ data, error, status }) => {
      if (request.signal.aborted) return
      if (status === 401 || (!error && !data)) return onSessionLost()
      setResponse({ request: requestNumber, questions: error ? false : data.questions })
    })
    return () => request.abort()
  }, [onSessionLost, requestNumber])
  const questions = response?.request === requestNumber ? response.questions : undefined
  const game = questions || []
  const question = game.find((q) => q.play === playthrough.reveal) ?? game.find((q) => !playthrough.guesses.has(q.play))
  const chosen = question?.choices.find(({ id }) => id === playthrough.guesses.get(question.play))
  const author = question?.choices.find(({ id }) => id === question.author)
  return (
    <section className="notice quote-game">
      <h1>{t.quoteGame}</h1>
      {questions === undefined && <div aria-busy="true" aria-label={t.loading} />}
      {questions === false && <Retry onClick={refresh} />}
      {question ? <>
        <blockquote lang="tr" dir="auto">{question.quote}</blockquote>
        {!chosen && question.choices.map(({ id, name }) => (
          <button key={id} className="btn" lang="tr" onClick={() => {
            if (playthrough.guesses.has(question.play)) return
            playthrough.guesses.set(question.play, id)
            playthrough.reveal = question.play
            redraw()
          }}>{name}</button>
        ))}
        {chosen && author && <>
          <p role="status">{named(t.quoteReveal, author.name)} {named(t.quoteGuess, chosen.name)}</p>
          <MemoryLink question={question} label={t.quoteOpenMemory} />
          <button className="btn" onClick={() => { playthrough.reveal = null; refresh() }}>{t.quoteContinue}</button>
        </>}
      </> : game.length > 0 ? <>
        <p role="status">{t.quoteScore(`${game.filter((q) => playthrough.guesses.get(q.play) === q.author).length} / ${game.length}`)}</p>
        {game.map((q) => <MemoryLink key={q.play} question={q} />)}
      </> : questions && <p role="status">{t.quoteUnavailable}</p>}
    </section>
  )
}

function MemoryLink({ question, label }: { question: Question; label?: string }) {
  const path = memoryPath(question.memory)
  return <a className="btn" href={path} lang={label === undefined ? 'tr' : undefined} onClick={follow(path, { path: quotePath }, { kind: 'message', id: question.id, query: '' })}>{label ?? question.quote}</a>
}
