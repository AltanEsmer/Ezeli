// Hiding as a friend sees it. The data is the real import of the made-up weekend export under a chat
// of its own, and the real owner commands `memory`, `hide` and `show`. Hiding adds no screen: the
// memory and the timeline must simply not show what is hidden, and a signed-in person's own token
// must not be able to read it from the database or the bucket either.
import { createClient } from '@supabase/supabase-js'
import { cpSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { type Page, expect, test } from '@playwright/test'
import { localStack } from '../stack.ts'
import { addPerson, apiUrl, findLines, fruit, jumpBox, jumpField, jumpLines, keepButton, newer, older, openJump, openPlaces, openWide, ownerCommand, placesBox, position, publishableKey, stageDate, stagePhoto } from './support.ts'

const CHAT = 'Gizli Tatil'
const stack = localStack()
const owner = createClient(stack.apiUrl, stack.secretKey, { auth: { persistSession: false } })
test.describe.configure({ mode: 'serial' })

let july14 = ''
let july15 = ''
const ids: string[] = []

// The made-up photos of the fixtures are all the same bytes; a hidden photo is also known by its
// bytes, so give each its own colour, as real photos have.
async function distinctWeekend(): Promise<string> {
  const folder = mkdtempSync(join(tmpdir(), 'ezeli-gizli-'))
  cpSync('tests/fixtures/whatsapp-iphone/weekend', folder, { recursive: true })
  for (const [index, name] of readdirSync(folder).filter((file) => file.endsWith('.jpg')).entries()) {
    await sharp({ create: { width: 32, height: 24, channels: 3, background: { r: 30 + index * 37, g: 90, b: 140 } } }).jpeg().toFile(join(folder, name))
  }
  return folder
}

// A memory's address now: it moves when its first photo is hidden.
const addressOf = async (id: string) => (await owner.from('memories').select('key').eq('id', id).single()).data!.key as string

test.beforeAll(async () => {
  const result = ownerCommand(['import', await distinctWeekend(), '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', CHAT])
  expect(result.stderr).toBe('')
  expect(result.status).toBe(0)
  const chat = await owner.from('chats').select('id').eq('name', CHAT).single()
  const found = await owner.from('memories').select('id, key').eq('chat_id', chat.data!.id).order('at')
  ids.push(...found.data!.map((memory) => memory.id))
  ;[july14, july15] = found.data!.map((memory) => memory.key)
})

// The code (first word) of the first line of the owner's listing that matches.
function numberOf(key: string, matching: RegExp): string {
  const listing = ownerCommand(['memory', `/m/${key}`]).stdout
  const line = listing.split('\n').find((candidate) => matching.test(candidate))
  if (!line) throw new Error(`no line matches ${matching}:\n${listing}`)
  return line.trim().split(/\s+/)[0]!
}

async function signIn(page: Page) {
  await page.goto(addPerson(fruit('Karpuz')))
  await expect(stageDate(page)).toBeVisible()
}

const talk = (page: Page) => page.getByRole('region', { name: 'Conversation' })

test('a hidden photo and a hidden message are gone from the memory, and the link to the photo stops working', async ({ page, request }) => {
  await signIn(page)
  await page.goto(`/m/${july14}`)
  await expect(page.getByRole('group', { name: 'Photos' }).getByRole('button')).toHaveCount(2)
  await expect(talk(page).getByText('Yarın tekneye gidiyoruz')).toBeVisible()
  const held = await stagePhoto(page).locator('img').getAttribute('src')
  expect((await request.get(held!)).ok()).toBe(true)

  const photo = ownerCommand(['hide', july14, numberOf(july14, /\[Photo\]/)])
  const next = await addressOf(ids[0]!)
  const message = ownerCommand(['hide', next, numberOf(next, /Yarın tekneye gidiyoruz/)])
  expect(photo.status).toBe(0)
  expect(message.status).toBe(0)

  // The memory looks as if the photo was never sent: its address is now the next photo's.
  expect(await addressOf(ids[0]!)).not.toBe(july14)
  await page.goto(`/m/${july14}`)
  await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
  await page.goto(`/m/${await addressOf(ids[0]!)}`)
  await expect(stagePhoto(page).locator('img')).toHaveCount(1)
  await expect(page.getByRole('group', { name: 'Photos' })).toHaveCount(0)
  await expect(talk(page).locator('img')).toHaveCount(1)
  await expect(talk(page).getByText('Yarın tekneye gidiyoruz')).toHaveCount(0)
  // A link a friend already held opens nothing: the files are gone.
  expect((await request.get(held!)).ok()).toBe(false)
  // Hiding is not a change of grouping: the rest of the conversation is still there.
  await expect(talk(page).getByText('Çok güzel çıkmış')).toBeVisible()
})

test('a hidden message returns with the next import once it is shown, not before', async ({ page }) => {
  await signIn(page)
  const listing = ownerCommand(['hidden']).stdout.split('\n')
  const start = listing.findIndex((line) => line.trim() === CHAT)
  const code = listing.slice(start + 1).find((line) => /Limon.*: message/.test(line))!.trim().split(/\s+/)[0]!
  expect(ownerCommand(['show', code]).status).toBe(0)

  await page.goto(`/m/${await addressOf(ids[0]!)}`)
  await expect(talk(page).getByText('Yarın tekneye gidiyoruz')).toHaveCount(0)
  const again = ownerCommand(['import', await distinctWeekend(), '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', CHAT])
  expect(again.status).toBe(0)
  await page.goto(`/m/${await addressOf(ids[0]!)}`)
  await expect(talk(page).getByText('Yarın tekneye gidiyoruz')).toBeVisible()
})

test('a memory whose only photo is hidden leaves the timeline, and its address is a memory that is not there', async ({ page, request }) => {
  await signIn(page)
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!
    return JSON.parse(localStorage.getItem(key)!).access_token as string
  })
  // The timeline pages hold only the memories near the screen, so ask the view for this memory.
  const onTimeline = async () => (await (await request.get(`${apiUrl}/rest/v1/timeline?select=key&key=eq.${july15}`, { headers: { apikey: publishableKey, authorization: `Bearer ${token}` } })).json()) as unknown[]
  const counted = async () => ((await (await request.post(`${apiUrl}/rest/v1/rpc/timeline_strip`, { headers: { apikey: publishableKey, authorization: `Bearer ${token}` } })).json()) as { total: number; counts: number[] })
  const scoped = async (person: string) => ((await (await request.post(`${apiUrl}/rest/v1/rpc/timeline_strip`, { headers: { apikey: publishableKey, authorization: `Bearer ${token}` }, data: { p_person: person } })).json()) as { total: number })
  const sender = await scoped('fistik')
  const writer = await scoped('karpuz')
  const before = await counted()
  expect(await onTimeline()).toHaveLength(1)
  await page.goto(`/m/${july15}`)
  await expect(page.getByText('Şu suyun rengine bak')).toBeVisible()
  const total = (n: number) => new RegExp(`^[\\d,]+ of ${n.toLocaleString('en-US')}$`)
  await expect(page.getByText(total(before.total))).toBeVisible()

  expect(ownerCommand(['hide', july15, numberOf(july15, /\[Photo\]/)]).status).toBe(0)

  // A friend who stays on the stage sees the new count with the next memory opened, once the counts
  // are five minutes old.
  await page.clock.install()
  await page.clock.fastForward('06:00')
  await older(page).click()
  await expect(page.getByText(total(before.total - 1))).toBeVisible()

  // The strip counts one memory less, in its total and in its bars.
  const after = await counted()
  expect(after.total).toBe(before.total - 1)
  // Nor does a person's scope count it, whether they sent the photo or only wrote in it.
  expect((await scoped('fistik')).total).toBe(sender.total - 1)
  expect((await scoped('karpuz')).total).toBe(writer.total - 1)
  expect(after.counts.reduce((a, b) => a + b, 0)).toBe(before.counts.reduce((a, b) => a + b, 0) - 1)
  await page.goto('/')
  await expect(page.getByText(total(after.total))).toBeVisible()
  expect(await onTimeline()).toEqual([])
  await page.goto(`/m/${july15}`)
  await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
  // Nothing of it, not even the sentence after the photo.
  await expect(page.getByText('Şu suyun rengine bak')).toHaveCount(0)
})

test('with the friend\'s own token, nothing hidden can be read from the database or the bucket', async ({ page, request }) => {
  await signIn(page)
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!
    return JSON.parse(localStorage.getItem(key)!).access_token as string
  })
  const headers = { apikey: publishableKey, authorization: `Bearer ${token}` }
  const get = async (path: string) => (await request.get(`${apiUrl}/rest/v1/${path}`, { headers })).json()

  const memory = { data: { id: ids[1]! } }
  expect(await get(`memories?id=eq.${memory.data!.id}&select=id`)).toEqual([])
  expect(await get(`messages?memory_id=eq.${memory.data!.id}&select=id`)).toEqual([])
  expect(await get(`photos?memory_id=eq.${memory.data!.id}&select=id`)).toEqual([])
  expect(await get(`timeline?id=eq.${memory.data!.id}&select=id`)).toEqual([])
  expect((await request.get(`${apiUrl}/rest/v1/hidden?select=id`, { headers })).ok()).toBe(false)
  expect((await request.get(`${apiUrl}/rest/v1/chats?select=secret`, { headers })).ok()).toBe(false)
  expect((await request.get(`${apiUrl}/rest/v1/photos?select=content_hash`, { headers })).ok()).toBe(false)
  const detail = await request.post(`${apiUrl}/rest/v1/rpc/memory_detail`, { headers, data: { p_key: july15 } })
  expect(await detail.json()).toBeNull()

  // The hidden photo of the 14th: no row, no file, in either size.
  const files = await owner.storage.from('photos').list((await owner.from('chats').select('id').eq('name', CHAT).single()).data!.id)
  const keys = (await owner.from('photos').select('key').in('key', [july15])).data
  expect(keys).toEqual([])
  expect(files.data!.some((file) => file.name.startsWith(july15))).toBe(false)
})

test('a memory whose address moved still opens from the jump box, with its viewer, Older and Newer', async ({ page }) => {
  await signIn(page)
  const key = await addressOf(ids[0]!)
  expect(key).not.toBe(july14)

  // A word of a message that was not hidden finds the memory, under its new address.
  await findLines(page, 'ışık şahane')
  const line = jumpLines(page).and(page.locator(`[href$="/m/${key}"]`))
  await expect(line).toHaveCount(1)
  await line.click()

  // The photo that is left opens full screen, and the phone's Back closes it and stays here.
  await stagePhoto(page).click()
  const viewer = page.getByRole('dialog', { name: 'Photo' })
  await expect(viewer.getByText('1 / 1')).toBeVisible()
  await page.goBack()
  await expect(viewer).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/m/${key}$`))

  // Older and Newer step to the neighbours.
  const later = newer(page)
  const earlier = older(page)
  await expect(later.or(earlier).first()).toBeEnabled()
  await ((await later.isEnabled()) ? later : earlier).click()
  await expect(page).not.toHaveURL(new RegExp(`/m/${key}$`))
})

// One test hides a message, a photo and a memory and looks for each where a friend could still meet it: the stage,
// the strip's counts, the jump box's results, Places and a kept set. Earlier tests of this file cover the stage and
// the strip's counts for a photo and a message of the weekend chat, and that the database and the bucket refuse
// what is hidden; this one adds the jump box, Places and Kept, and has all three kinds together on a chat of
// its own, whose photos carry a location (a made-up harbour) and whose texts are found nowhere else.
test('a hidden message, photo and memory are absent from the stage, the strip, the jump box, Places and a kept set', async ({ browser }) => {
  test.setTimeout(180_000)
  const name = 'Gizli Üç'
  const folder = mkdtempSync(join(tmpdir(), 'ezeli-gizli-uc-'))
  const place = (index: number) => ({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: `${36 + index}/1 33/1 0/1`, GPSLongitudeRef: 'E', GPSLongitude: '29/1 7/1 0/1' } })
  for (const [index, file] of ['00000001-PHOTO.jpg', '00000002-PHOTO.jpg', '00000003-PHOTO.jpg'].entries()) {
    await sharp({ create: { width: 32, height: 24, channels: 3, background: { r: 210 - index * 60, g: 40 + index * 50, b: 90 } } }).withExif(place(index)).jpeg().toFile(join(folder, file))
  }
  const sent = (when: string, who: string, text: string) => `[${when}] ${who}: ${text}`
  writeFileSync(join(folder, '_chat.txt'), [
    sent('12.09.2022, 18:00:00', 'Limon L', '\u200e<attached: 00000001-PHOTO.jpg>'),
    sent('12.09.2022, 18:01:00', 'Limon L', 'Zeytin tepsisi sıcak'),
    sent('12.09.2022, 18:02:00', 'Karpuz K', '\u200e<attached: 00000002-PHOTO.jpg>'),
    sent('12.09.2022, 18:03:00', 'Karpuz K', 'Kayısı kokusu geldi'),
    sent('20.09.2022, 18:00:00', 'Fıstık F', '\u200e<attached: 00000003-PHOTO.jpg>'),
    sent('20.09.2022, 18:01:00', 'Fıstık F', 'Dut ağacı gölgesi'),
  ].join('\n') + '\n')
  const imported = ownerCommand(['import', folder, '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', name, '--date-order', 'day-first'])
  expect(imported.stderr).toBe('')
  expect(imported.status).toBe(0)
  const chat = await owner.from('chats').select('id').eq('name', name).single()
  const [kept, doomed] = (await owner.from('memories').select('key').eq('chat_id', chat.data!.id).order('at')).data!.map((memory) => memory.key as string)

  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
  try {
    // A friend keeps both memories, and reads the numbers that must go down: the strip's count, the kept set, the located photos.
    await expect(stageDate(page)).toBeVisible()
    for (const key of [kept!, doomed!]) {
      await page.goto(`/m/${key}`)
      // The button says "Kept" at once; the keep is saved after, so wait for that before leaving the memory.
      const saved = page.waitForResponse((response) => response.url().includes('/rest/v1/keeps') && response.request().method() === 'POST')
      await keepButton(page).click()
      await expect(keepButton(page)).toHaveAccessibleName('Kept')
      expect((await saved).ok()).toBe(true)
    }
    const numbers = async (text: RegExp) => ((await page.getByText(text).first().textContent()) ?? '').match(/[\d,]+/g)!.map((each) => Number(each.replace(/,/g, '')))
    const total = (await numbers(/^[\d,]+ of [\d,]+$/))[1]!
    await openPlaces(page)
    const located = (await numbers(/^[\d,]+ located photos?$/))[0]!
    await page.keyboard.press('Escape')
    await page.goto('/?of=_kept')
    await expect(page.locator('header .line')).toHaveText(`2 kept of ${total.toLocaleString('en-US')} memories`)

    // The owner hides the message, the second photo of the first memory, and the whole second memory.
    const listing = ownerCommand(['memory', `/m/${kept}`]).stdout.split('\n')
    const codeOf = (matching: RegExp, nth = 0) => listing.filter((line) => matching.test(line))[nth]!.trim().split(/\s+/)[0]!
    expect(ownerCommand(['hide', kept!, codeOf(/Zeytin tepsisi/)]).status).toBe(0)
    expect(ownerCommand(['hide', kept!, codeOf(/\[Photo\]/, 1)]).status).toBe(0)
    expect(ownerCommand(['hide', doomed!, '--yes']).status).toBe(0)

    // The stage: the first memory has one photo and not the line; the second is a memory that is not there.
    await page.goto(`/m/${kept}`)
    const talk = page.getByRole('region', { name: 'Conversation' })
    await expect(talk.getByText('Kayısı kokusu geldi')).toBeVisible()
    await expect(talk.getByText('Zeytin tepsisi sıcak')).toHaveCount(0)
    await expect(talk.getByRole('button', { name: /^Open photo/ })).toHaveCount(1)
    await expect(page.getByRole('group', { name: 'Photos' })).toHaveCount(0)
    // The strip's count: one memory less (the photo and the message are not memories).
    // The file runs serially, so the number is exact: the memory that was hidden is the one that is gone.
    await expect.poll(async () => (await numbers(/^[\d,]+ of [\d,]+$/))[1]!).toBe(total - 1)
    await page.goto(`/m/${doomed}`)
    await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()

    // The jump box: a line that was found before (the control) is found, and neither hidden line is, once the box has answered.
    await page.goto(`/m/${kept}`)
    await expect(stageDate(page)).toBeVisible()
    await openJump(page)
    const searchFor = async (words: string) => {
      await jumpField(page).fill(words)
      await jumpField(page).press('Enter')
    }
    await searchFor('Kayısı kokusu')
    await expect(jumpLines(page)).toHaveCount(1)
    for (const words of ['Zeytin tepsisi', 'Dut ağacı']) {
      await searchFor(words)
      await expect(jumpBox(page).locator('strong', { hasText: 'Nothing found' })).toBeVisible()
      await expect(jumpLines(page)).toHaveCount(0)
    }
    await page.keyboard.press('Escape')

    // Places: the hidden photo and the photo of the hidden memory are gone from the count.
    await openPlaces(page)
    await expect(placesBox(page).getByText(new RegExp(`^${(located - 2).toLocaleString('en-US')} located photos?$`))).toBeVisible()
    await page.keyboard.press('Escape')

    // The kept set: only the first memory is left in it, in the header, in the count and as the only memory to step through.
    await page.goto('/?of=_kept')
    await expect(page.locator('header .line')).toHaveText(`1 kept of ${(total - 1).toLocaleString('en-US')} memories`)
    await expect(position(page, '1 of 1')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Conversation' }).getByText('Kayısı kokusu geldi')).toBeVisible()
  } finally {
    await context.close()
    // The photos of this chat carry a place, and later tests count the located photos: leave none of them behind.
    const cleaned = ownerCommand(['hide', kept!, '--yes'])
    expect(cleaned.status, `the clean-up hide failed:\n${cleaned.stderr}${cleaned.stdout}`).toBe(0)
  }
})
