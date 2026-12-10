// The made-up archive for looking closer on the strip (closer.spec.ts), made at test time with the real
// import and never committed. It starts from an empty database and holds:
//   2001 to 2025   one memory a year, 15 July (25 years: more than a phone has room to label)
//   March 2043     exactly 80 memories, April 2043 exactly 81 (the limit of the dots, on both sides)
//   2046           30 memories in February, May and August only (a year of 80 or fewer; the other months are empty)
//   2050           three memories, for the hiding test
import { rmSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { apiUrl, ownerCommand, secretKey } from './support.ts'
import wipe from './wipe.ts'

// The same place is read back in closer.spec.ts.
const place = 'Kıyı Yolu'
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

// `n` memories over the days of a month, up to three a day at 04:00, 10:00 and 16:00, oldest first (an
// export is in order): no two at one moment.
function month(year: number, m: number, days: number, n: number, name: string) {
  const seen = new Map<number, number>()
  return Array.from({ length: n }, (_, i) => {
    const day = 1 + Math.floor((i * days) / n)
    const nth = seen.get(day) ?? 0
    seen.set(day, nth + 1)
    return { when: `${pad(day)}.${pad(m)}.${year}, ${pad(4 + nth * 6)}:00:00`, text: `${name} ${i}` }
  })
}

test('the archive for looking closer is imported', async () => {
  test.setTimeout(300_000)
  await wipe()
  load(await makeSmallExport(Array.from({ length: 25 }, (_, i) => ({ when: `15.07.${2001 + i}, 12:00:00`, text: `Yıl ${2001 + i}` }))), 'Yıllar Albümü')
  load(await makeSmallExport(month(2043, 3, 31, 80, 'Seksen')), 'Seksen Anı')
  load(await makeSmallExport(month(2043, 4, 30, 81, 'Seksen Bir')), 'Seksen Bir Anı')
  load(await makeSmallExport([2, 5, 8].flatMap((m) => month(2046, m, 28, 10, `Yıl 2046 Ay ${m}`))), 'Otuz Anı')
  load(await makeSmallExport(['10.01.2050, 10:00:00', '10.02.2050, 10:00:00', '10.03.2050, 10:00:00'].map((when, i) => ({ when, text: `Gizli Yıl ${i}` }))), 'Gizli Yıl')

  // One memory of March 2043 has a place (the owners write it; the import does not).
  const owner = createClient(apiUrl, secretKey, { auth: { persistSession: false } })
  const found = await owner.from('timeline').select('id').eq('local_at', '2043-03-14T10:00:00').single()
  expect(found.error).toBeNull()
  const written = await owner.from('memories').update({ place }).eq('id', found.data!.id)
  expect(written.error).toBeNull()
})
