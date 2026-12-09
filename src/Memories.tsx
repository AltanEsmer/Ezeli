import { memo, useLayoutEffect, useRef } from 'react'
import { formatMonth, language } from './i18n.ts'
import type { Chunk, MemoryCard } from './memories.ts'
import { MemoryItem, useNear } from './MemoryItem.tsx'

type Group = { month: string; memories: MemoryCard[] }

export function groupRows(chunks: Chunk[]) {
  return chunks.map((chunk) => {
    const groups: Group[] = []
    for (const memory of chunk.memories) {
      const last = groups.at(-1)
      if (last?.month === memory.month) last.memories.push(memory)
      else groups.push({ month: memory.month, memories: [memory] })
    }
    return { chunk, groups }
  })
}

// One page of the run. Near the screen it holds its memories; far away it is an empty box of the
// height it had, so nothing moves and the page stays small however far the friend has gone.
// `lang` is only here so that a change of language draws the memories again.
export const ChunkView = memo(function ChunkView({ chunk, groups, heights, lang }: { chunk: Chunk; groups: Group[]; heights: Map<number, number>; lang: string }) {
  const box = useRef<HTMLDivElement>(null)
  const near = useNear(box, true)

  useLayoutEffect(() => {
    if (!near || !box.current) return
    const element = box.current
    heights.set(chunk.id, element.offsetHeight)
    const watch = new ResizeObserver(() => heights.set(chunk.id, element.offsetHeight))
    watch.observe(element)
    return () => watch.disconnect()
  }, [near, chunk.id, heights])

  return (
    <div ref={box} className="tl-chunk" data-chunk={chunk.id} style={near ? undefined : { height: heights.get(chunk.id) }}>
      {near &&
        groups.map((group) => (
          <section key={group.memories[0]!.id} data-month={group.month} aria-label={formatMonth(language, group.month)}>
            {group.memories.map((memory) => (
              <MemoryItem key={memory.id} memory={memory} lang={lang} />
            ))}
          </section>
        ))}
    </div>
  )
})
