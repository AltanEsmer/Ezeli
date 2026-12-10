// Two more made-up chats for the tests after it, imported once: one on 1 December 2022 whose messages all come
// before its photo, one on 10 November 2022 whose photo has a caption. (They were the data of the timeline list's
// tests; the tests that count memories further down expect them.)
import { expect, test } from '@playwright/test'
import { ownerCommand } from './support.ts'

const fixtures = 'tests/fixtures/whatsapp-iphone'

test('the two chats are imported', () => {
  for (const [folder, chat] of [['line-before', 'Akşam Yemeği'], ['caption', 'Kıyı Notu']] as const) {
    const result = ownerCommand(['import', `${fixtures}/${folder}`, '--people', `${fixtures}/people.json`, '--timezone', 'Europe/Istanbul', '--chat', chat, '--date-order', 'day-first'])
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  }
})
