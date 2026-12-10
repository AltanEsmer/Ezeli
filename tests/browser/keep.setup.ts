// The made-up archive for Keep (keep.spec.ts), made at test time with the real import and never
// committed. It starts from an empty database and holds:
//   15 July of 2010 to 2017   one memory a year (eight memories, each year at its own level of the strip)
//   March 2043                85 memories (more than 80, so the strip draws marks and no dots there)
import { rmSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { ownerCommand } from './support.ts'
import wipe from './wipe.ts'

const pad = (n: number) => String(n).padStart(2, '0')

function load(dir: string, chat: string) {
  try {
    const result = ownerCommand(['import', dir, '--timezone', 'Europe/Istanbul', '--chat', chat, '--date-order', 'day-first', '--photo-gap', '0', '--before', '0', '--after', '0', '--people', 'tests/fixtures/whatsapp-iphone/people.json'])
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('the archive for Keep is imported', async () => {
  test.setTimeout(300_000)
  await wipe()
  load(await makeSmallExport(Array.from({ length: 8 }, (_, i) => ({ when: `15.07.${2010 + i}, 12:00:00`, text: `Yıl ${2010 + i}` }))), 'Yıl Yıl')
  // Up to three a day at 04:00, 10:00 and 16:00, oldest first.
  const seen = new Map<number, number>()
  load(await makeSmallExport(Array.from({ length: 85 }, (_, i) => {
    const day = 1 + Math.floor((i * 31) / 85)
    const nth = seen.get(day) ?? 0
    seen.set(day, nth + 1)
    return { when: `${pad(day)}.03.2043, ${pad(4 + nth * 6)}:00:00`, text: `Yoğun ${i}` }
  })), 'Yoğun Mart')
})
