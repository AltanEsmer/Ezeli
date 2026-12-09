import { t } from './i18n.ts'
import { type MemoryDetail, setKept, useKeepFailed, useKept } from './memory.ts'

// The clock time of the memory as the strip writes it (the chat's own time, no zone).
const localAt = ({ at, timezone }: MemoryDetail) => new Date(at).toLocaleString('sv-SE', { timeZone: timezone }).replace(' ', 'T')

// Keep: a private mark, not a like. It shows the new state at once and saves after; a second press
// takes it back, and a save that fails puts it back and says so. The row of the comment field holds it.
// Its word says the state (Keep, Kept), so it is not also a pressed button: that would say it twice.
export function Keep({ memoryKey, memory, onSessionLost }: { memoryKey: string; memory: MemoryDetail; onSessionLost: () => void }) {
  const kept = useKept(memoryKey, memory.kept) ?? false
  const failed = useKeepFailed(memoryKey)
  return (
    <>
      <button type="button" className="keep" data-kept={kept || undefined} onClick={() => void setKept(memoryKey, localAt(memory), !kept, kept, onSessionLost)}>
        <svg width="18" height="18" viewBox="0 0 16 16" fill={kept ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M4 2.500h8v11L8 10.500l-4 3z" /></svg>
        {kept ? t.kept : t.keep}
      </button>
      {failed && <p role="alert">{t.keepFailed}</p>}
    </>
  )
}
