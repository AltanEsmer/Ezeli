// More chats for the people tests, imported once (see memory.setup.ts): two chats in different
// time zones whose newest memories are on days that differ from the same moments in UTC, and a
// chat in which a person is only named in someone else's text. Karpuz sends the photos and Limon
// writes the text (large.ts). A fourth chat of two March 2018 memories, older than everything else
// here, holds five people of its own (Armut, Elma, Erik, Kiraz and Muz) who each wrote in the first
// and two of them in the second, so the group is ten people, more than a phone has room to show.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { ownerCommand } from './support.ts'

const people = 'tests/fixtures/whatsapp-iphone/people.json'

test('the people chats are imported', async () => {
  const chats = [
    // 22:30 UTC on 13 January: the 14th in Istanbul. 04:30 UTC on 21 January: the 20th in New York.
    { name: 'Saat Dilimi İstanbul', zone: 'Europe/Istanbul', memories: [{ when: '14.01.2024, 01:30:00', text: 'Gece yarısından sonra' }] },
    { name: 'Saat Dilimi New York', zone: 'America/New_York', memories: [{ when: '20.01.2024, 23:30:00', text: 'Gece yarısından önce' }] },
    // Çilek is named in the text but sends nothing in this memory.
    { name: 'Anılan Kişi', zone: 'Europe/Istanbul', memories: [{ when: '18.01.2024, 12:00:00', text: 'Çilek bunu görmeli' }] },
  ]
  for (const { name, zone, memories } of chats) {
    const dir = await makeSmallExport(memories)
    try {
      const result = ownerCommand(['import', dir, '--people', people, '--timezone', zone, '--chat', name])
      expect(result.stderr).toBe('')
      expect(result.status).toBe(0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

// The fruit chat: the photos are Karpuz's, the words are the new people's, all at one clock time so
// each memory is one. The people file is the usual one with the five new people added.
test('the chat of five more people is imported', async () => {
  const dir = await makeSmallExport([{ when: '10.03.2018, 12:00:00', text: 'x' }, { when: '12.03.2018, 12:00:00', text: 'y' }])
  const file = join(mkdtempSync(join(tmpdir(), 'ezeli-fruit-')), 'people.json')
  const more = ['Armut', 'Elma', 'Erik', 'Kiraz', 'Muz']
  const known = JSON.parse(readFileSync(people, 'utf8')) as { people: object[] }
  writeFileSync(file, JSON.stringify({ people: [...known.people, ...more.map((name) => ({ id: name.toLowerCase(), name, whatsapp: [`${name} ${name[0]}`] }))] }))
  const line = (day: string, photo: number | null, name: string, text = '') => `${photo ? '\u200e' : ''}[${day}.03.2018, 12:00:00] ${name}: ${photo ? `\u200e<attached: 0000000${photo}-PHOTO.jpg>` : text}`
  writeFileSync(join(dir, '_chat.txt'), [
    line('10', 1, 'Karpuz K'), ...more.map((name) => line('10', null, `${name} ${name[0]}`, `Meyve tabağı ${name}`)),
    line('12', 2, 'Karpuz K'), line('12', null, 'Armut A', 'İkinci tabak'), line('12', null, 'Elma E', 'Çok güzel'), '',
  ].join('\n'))
  try {
    const result = ownerCommand(['import', dir, '--people', file, '--timezone', 'Europe/Istanbul', '--chat', 'Meyve Sofrası', '--date-order', 'day-first'])
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(join(file, '..'), { recursive: true, force: true })
  }
})
