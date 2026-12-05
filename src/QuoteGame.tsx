import { Retry } from './Retry.tsx'
import { useEffect, useState } from 'react'
import { t } from './i18n.ts'
import { follow, memoryPath, quotePath } from './route.ts'
import { supabase } from './supabase.ts'

type Choice = { id: string; name: string }
type Question = { play: string; id: string; quote: string; memory: string; author: string; choices: Choice[] }
function named(label: (name: string) => string, name: string) {
  const [before, after] = label('\0').split('\0')
  return <>{before}<span lang="tr">{name}</span>{after}</>
}
export function QuoteGame({ guesses, onSessionLost }: { guesses: Map<string, string>; onSessionLost: () => void }) {
  const [question, setQuestion] = useState<Question | null | false>()
  const [retry, setRetry] = useState(0)
  const [guess, setGuess] = useState<string>()
  useEffect(() => {
    const request = new AbortController()
    void supabase.rpc('quote_question').abortSignal(request.signal).then(({ data, error, status }) => {
      if (request.signal.aborted) return
      if (status === 401 || (!error && !data)) return onSessionLost()
      const loaded = error ? false : (data.question as Question | null)
      setGuess(loaded ? guesses.get(loaded.play) : undefined)
      setQuestion(loaded)
    })
    return () => request.abort()
  }, [guesses, onSessionLost, retry])
  const author = question && question.choices.find(({ id }) => id === question.author)
  const chosen = question && question.choices.find(({ id }) => id === guess)
  return (
    <section className="notice quote-game">
      <h1>{t.quoteGame}</h1>
      {question === undefined && <div aria-busy="true" aria-label={t.loading} />}
      {question === null && <p role="status">{t.quoteUnavailable}</p>}
      {question === false && <Retry onClick={() => setRetry(retry + 1)} />}
      {question && <>
        <blockquote lang="tr" dir="auto">{question.quote}</blockquote>
        {!chosen && question.choices.map(({ id, name }) => (
          <button key={id} className="btn" lang="tr" onClick={() => {
            if (guesses.has(question.play)) return
            guesses.set(question.play, id)
            setGuess(id)
          }}>{name}</button>
        ))}
        {chosen && author && <>
          <p role="status">{named(t.quoteReveal, author.name)} {named(t.quoteGuess, chosen.name)}</p>
          <a className="btn" href={memoryPath(question.memory)} onClick={follow(memoryPath(question.memory), { path: quotePath }, { kind: 'message', id: question.id, query: '' })}>{t.quoteOpenMemory}</a>
        </>}
      </>}
    </section>
  )
}
