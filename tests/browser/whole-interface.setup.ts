// A made-up chat of its own for the walk of the whole interface: three memories in the same month of three
// years (so "Other years" has something to offer), each with one photo, a made-up line to search for, and
// one very long line. The walk reads them; the clean-up project below hides them again.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { expect, test } from '@playwright/test'
import { ownerCommand } from './support.ts'

const CHAT = 'Gün Dönümü'

test('the chat of the walk is imported', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'ezeli-gun-donumu-'))
  const files = ['00000001-PHOTO.jpg', '00000002-PHOTO.jpg', '00000003-PHOTO.jpg']
  for (const [index, file] of files.entries()) {
    await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 200 - index * 50, g: 60 + index * 40, b: 110 } } }).jpeg().toFile(join(folder, file))
  }
  const long = `Kayısı bahçesinde ${'uzun bir öğleden sonra anlatısı '.repeat(12)}bitti`
  const lines = [
    '[05.07.2019, 18:00:00] Limon L: ‎<attached: 00000001-PHOTO.jpg>',
    '[05.07.2019, 18:01:00] Limon L: Kayısı toplama günü',
    '[06.07.2020, 18:00:00] Karpuz K: ‎<attached: 00000002-PHOTO.jpg>',
    '[06.07.2020, 18:01:00] Karpuz K: Kayısı reçeli kaynadı',
    '[07.07.2021, 18:00:00] Fıstık F: ‎<attached: 00000003-PHOTO.jpg>',
    `[07.07.2021, 18:01:00] Fıstık F: ${long}`,
  ]
  writeFileSync(join(folder, '_chat.txt'), `${lines.join('\n')}\n`)
  const result = ownerCommand(['import', folder, '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', CHAT, '--date-order', 'day-first'])
  expect(result.stderr).toBe('')
  expect(result.status).toBe(0)
})
