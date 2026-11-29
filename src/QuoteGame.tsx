import { useEffect, useReducer, useState } from 'react'
import { t } from './i18n.ts'
import { Retry } from './Retry.tsx'
import { follow, memoryPath, quotePath } from './route.ts'
import { supabase } from './supabase.ts'

type Choice = { id: string; name: string }
type Question = { play: string; id: string; quote: string; memory: string; author: string; choices: Choice[] }
export type Playthrough = { guesses: Map<string, string>; reveal: string | null }

export function QuoteGame({ play, onSessionLost }: { play: Playthrough; onSessionLost: () => void }) {
  const [questions, setQuestions] = useState<Question[] | false>()
  const [requestNumber, refresh] = useReducer((n: number) => n + 1, 0)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const request = new AbortController()
    void supabase.rpc('quote_questions').abortSignal(request.signal).then(({ data, error, status }) => {
      if (request.signal.aborted) return
      if (status === 401 || (!error && !data)) return onSessionLost()
      setQuestions(error ? false : data.questions)
    })
    return () => request.abort()
  }, [onSessionLost, requestNumber])
  const game = questions || []
  const question = game.find((q) => q.play === play.reveal) ?? game.find((q) => !play.guesses.has(q.play))
  const chosen = question?.choices.find(({ id }) => id === play.guesses.get(question.play))
  const author = question?.choices.find(({ id }) => id === question.author)
  return (
    <section className="notice quote-game">
      <h1>{t.quoteGame}</h1>
      {questions === undefined && <div aria-busy="true" aria-label={t.loading} />}
      {questions === false && <Retry onClick={refresh} />}
      {question ? <>
        <blockquote dir="auto">{question.quote}</blockquote>
        {!chosen && question.choices.map(({ id, name }) => (
          <button key={id} className="btn" onClick={() => {
            if (play.guesses.has(question.play)) return
            play.guesses.set(question.play, id)
            play.reveal = question.play
            redraw()
          }}>{name}</button>
        ))}
        {chosen && author && <>
          <p role="status">{t.quoteReveal(author.name)} {t.quoteGuess(chosen.name)}</p>
          <MemoryLink question={question} label={t.quoteOpenMemory} />
          <button className="btn" onClick={() => {
            play.reveal = null
            setQuestions(undefined)
            refresh()
          }}>{t.quoteContinue}</button>
        </>}
      </> : game.length > 0 && <>
        <p role="status">{t.quoteScore(`${game.filter((q) => play.guesses.get(q.play) === q.author).length} / ${game.length}`)}</p>
        {game.map((q) => <MemoryLink key={q.play} question={q} label={q.quote} />)}
      </>}
      {questions && !game.length && <p>{t.quoteUnavailable}</p>}
    </section>
  )
}

function MemoryLink({ question, label }: { question: Question; label: string }) {
  const path = memoryPath(question.memory)
  return <a className="btn" href={path} onClick={follow(path, { path: quotePath }, { kind: 'message', id: question.id, query: '' })}>{label}</a>
}
