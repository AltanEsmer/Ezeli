// The made-up chats of the Ask Ezeli tests, imported once (not by every worker of the tests, which would
// race to make the same people): a picnic with a memory of two photos, and the album of four days in
// June 2016, whose memories are the other sources of an answer.
import { expect, test } from '@playwright/test'
import { ownerCommand } from './support.ts'

const fixtures = 'tests/fixtures/whatsapp-iphone'

test('the chats of Ask Ezeli are imported', () => {
  for (const [folder, chat, more] of [['gather', 'Ask Ezeli Piknik', ['--before', '60', '--after', '120']], ['album', 'Ask Ezeli Albüm', ['--date-order', 'day-first']]] as const) {
    const result = ownerCommand(['import', `${fixtures}/${folder}`, '--people', `${fixtures}/people.json`, '--timezone', 'Europe/Istanbul', '--chat', chat, ...more])
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  }
})
