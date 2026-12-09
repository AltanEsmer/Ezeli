import { useEffect, useState } from 'react'
import { formatDateTime, language, t } from './i18n.ts'
import { type SearchJump, marked, matchRanges, useJumpTarget } from './searchMatch.tsx'
import { sessionGone, type Person } from './session.ts'
import { supabase } from './supabase.ts'

// The comments under a memory's conversation: tinted blocks with an accent line, under their own
// heading, and a plain field to write a new one. A comment is plain text, shown exactly as written.
// Nobody edits.
type Comment = { id: string; body: string; created_at: string; person_id: string; people: { display_name: string } | null }

const FIELDS = 'id, body, created_at, person_id, people(display_name)'
const MAX = 2000

// The comments of the memory on show. The list and the field are drawn apart (the field sits in the
// row at the bottom of the column), so the state is held by whoever draws both.
export function useComments(memoryKey: string, onSessionLost: () => void) {
  const [memory, setMemory] = useState<string | null>(null)
  const [list, setList] = useState<Comment[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = () => {
    setFailed(false)
    void (async () => {
      const found = await supabase.from('memories').select('id').eq('key', memoryKey).maybeSingle()
      // A dead session is the private page, not a failed list.
      if (found.error || !found.data) return (await sessionGone()) ? onSessionLost() : setFailed(true)
      const comments = await supabase.from('comments').select(FIELDS).eq('memory_id', found.data.id).order('created_at').order('id')
      if (comments.error) return setFailed(true)
      setMemory(found.data.id)
      setList(comments.data as unknown as Comment[])
    })()
  }
  useEffect(load, [memoryKey])
  return { memory, list, failed, load, setList }
}
type Comments = ReturnType<typeof useComments>

export function Comments({ comments: { list, failed, load, setList }, person, onSessionLost, jump }: { comments: Comments; jump?: SearchJump; person: Person; onSessionLost: () => void }) {
  return (
    <section className="cm" aria-label={t.comments}>
      <h2>{t.comments}</h2>
      <p className="cm-apart">{t.commentsApart}</p>
      {failed && (
        <div className="cm-failed">
          <p>{t.failedBody}</p>
          <button className="btn" onClick={load}>
            {t.retry}
          </button>
        </div>
      )}
      {list?.map((comment) => (
        <Note query={jump?.id === comment.id ? jump.query : undefined} key={comment.id} comment={comment} person={person} onSessionLost={onSessionLost} onGone={() => setList((now) => now && now.filter((c) => c.id !== comment.id))} />
      ))}
    </section>
  )
}

function Note({ comment, person, onSessionLost, onGone, query }: { query?: string; comment: Comment; person: Person; onSessionLost: () => void; onGone: () => void }) {
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  const target = useJumpTarget(Boolean(query))
  const mine = comment.person_id === person.id

  const remove = async () => {
    const removed = await supabase.from('comments').delete().eq('id', comment.id).select('id')
    // A delete the rules refuse is not an error: the database answers with no rows. Only a row
    // that was really deleted takes the note off the screen.
    if (!removed.error && removed.data.length > 0) return onGone()
    if (await sessionGone()) return onSessionLost()
    setAsking(false)
    setFailed(true)
  }

  return (
    <article className="cm-note" ref={query ? target : undefined} tabIndex={query ? -1 : undefined}>
      <div className="cm-head">
        <span lang="tr">{comment.people?.display_name}</span>
        <time dateTime={comment.created_at}>{formatDateTime(language, comment.created_at)}</time>
      </div>
      <p lang="tr" dir="auto">
        {query ? marked(comment.body, matchRanges(comment.body, query)) : comment.body}
      </p>
      {(mine || person.is_owner) &&
        (asking ? (
          <div className="cm-ask" role="group" aria-label={t.deleteAsk}>
            <span>{t.deleteAsk}</span>
            <button className="btn" onClick={() => void remove()}>
              {t.deleteYes}
            </button>
            <button className="cm-text" onClick={() => setAsking(false)}>
              {t.deleteNo}
            </button>
          </div>
        ) : (
          <button className="cm-text" onClick={() => setAsking(true)}>
            {t.deleteComment}
          </button>
        ))}
      {failed && <p role="alert">{t.deleteFailed}</p>}
    </article>
  )
}

// The row at the bottom of the column: one field, a send button and what is passed in (Keep).
export function CommentField({ comments: { memory, setList }, onSessionLost, children }: { comments: Comments; onSessionLost: () => void; children?: React.ReactNode }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const body = text.trim()

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!body || busy || !memory) return
    setBusy(true)
    setFailed(false)
    const added = await supabase.from('comments').insert({ memory_id: memory, body }).select(FIELDS).single()
    setBusy(false)
    if (added.error) return (await sessionGone()) ? onSessionLost() : setFailed(true)
    setText('')
    setList((now) => [...(now ?? []), added.data as unknown as Comment])
    // On a PC the column scrolls on its own, so the new comment may be out of sight.
    requestAnimationFrame(() => document.querySelector('.cm-note:last-of-type')?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <form className="acts" onSubmit={(event) => void send(event)}>
      <textarea aria-label={t.writeComment} placeholder={t.writeComment} lang="tr" dir="auto" rows={1} maxLength={MAX} value={text} onChange={(event) => setText(event.target.value)} />
      <button className="send" aria-label={t.addComment} disabled={!body || busy || !memory}>
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 13V3M3.500 7.500 8 3l4.500 4.500" /></svg>
      </button>
      {children}
      {failed && <p role="alert">{t.saveFailed}</p>}
    </form>
  )
}
