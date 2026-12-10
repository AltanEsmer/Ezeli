import { rmSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { makeSmallExport } from './large.ts'
import { addPerson, apiUrl, expectNoSidewaysScroll, findLines, fruit, jumpLines, newer, older, ownerCommand, secretKey } from './support.ts'

test.use({ locale: 'en-US' })

const runOwner = (args: string[]) => {
  const result = ownerCommand(args)
  expect(result.status, result.stderr).toBe(0)
  return result.stdout
}

async function importChat(chat: string, memories: Parameters<typeof makeSmallExport>[0], ...options: string[]) {
  const folder = await makeSmallExport(memories)
  try {
    runOwner(['import', folder, '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'UTC', '--chat', chat, '--date-order', 'day-first', ...options])
  } finally {
    rmSync(folder, { force: true, recursive: true })
  }
}

const search = findLines
const cardLink = (page: Page, caption: string) => jumpLines(page).filter({ hasText: caption }).first()
const relatedMemories = (page: Page) => page.getByRole('region', { name: 'Related memories' })

test('opens a nearby Memory from the same chat with no GPS and returns with Back', async ({ page }) => {
  const chat = 'Paper kite picnic'
  await importChat(chat, [
    { when: '08.05.2002, 20:00:00', text: 'Packing paper kites' },
    { when: '09.05.2002, 08:00:00', text: 'Flying paper kites' },
  ])

  await page.goto(addPerson(fruit('Peach')))
  await search(page, 'Packing paper kites')
  await cardLink(page, 'Packing paper kites').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wednesday, May 8, 2002')
  const origin = page.url()
  const related = relatedMemories(page)
  await expect(related.getByRole('heading', { name: 'Related memories' })).toBeVisible()
  const nearby = related.getByRole('link')
  await expect(nearby).toHaveCount(1)
  await expect(nearby).toContainText('May 9, 2002')
  await expect(nearby).toContainText(chat)
  await expect(nearby).toContainText('Same chat, within 24 hours')
  await nearby.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thursday, May 9, 2002')
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText('Flying paper kites')).toBeVisible()
  await expect(older(page)).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(origin)
  await expect(nearby).toContainText('May 9, 2002')
  await expect(newer(page)).toBeVisible()

  await page.getByRole('button', { name: /^Menu/ }).click()
  const savedLanguage = page.waitForResponse((response) => response.url().includes('/rpc/set_my_language'))
  await page.getByRole('button', { name: 'Türkçe' }).click()
  expect((await savedLanguage).ok()).toBe(true)
  await page.goto(origin)
  const turkish = page.getByRole('region', { name: 'Bağlantılı anılar' })
  await expect(turkish.getByRole('heading', { name: 'Bağlantılı anılar' })).toBeVisible()
  await expect(turkish.getByRole('link')).toContainText('Aynı sohbet, 24 saat içinde')
  await expect(turkish.getByRole('link')).toContainText('9 May 2002')
})

test('the back button of a followed related memory reads in the language chosen after following it', async ({ page }) => {
  await importChat('Lantern walk', [
    { when: '03.06.2005, 20:00:00', text: 'Lighting the lanterns' },
    { when: '04.06.2005, 08:00:00', text: 'Lanterns at dawn' },
  ])
  await page.goto(addPerson(fruit('Peach')))
  await search(page, 'Lighting the lanterns')
  await cardLink(page, 'Lighting the lanterns').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Friday, June 3, 2005')
  await relatedMemories(page).getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Saturday, June 4, 2005')
  // The words come from the label of the language, not from the history entry.
  await expect(page.getByRole('button', { name: /Related memories/ })).toBeVisible()

  await page.getByRole('button', { name: /^Menu/ }).click()
  const saved = page.waitForResponse((response) => response.url().includes('/rpc/set_my_language'))
  await page.getByRole('button', { name: 'Türkçe' }).click()
  expect((await saved).ok()).toBe(true)
  await page.keyboard.press('Escape')

  await expect(page.getByRole('button', { name: /Bağlantılı anılar/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Related memories/ })).toHaveCount(0)
})

test('distinguishes related Memories recorded in the same minute', async ({ page }) => {
  await importChat('Model railway outing', [
    { when: '22.08.2004, 10:00:00', text: 'Railway outing starts' },
    { when: '22.08.2004, 11:15:12', text: 'Railway arrival at the platform' },
    { when: '22.08.2004, 11:15:30', text: 'Railway departure from the platform' },
  ], '--photo-gap', '0', '--before', '0')

  await page.goto(addPerson(fruit('Apple')))
  await search(page, 'Railway outing starts')
  await cardLink(page, 'Railway outing starts').click()
  const origin = page.url()
  const related = relatedMemories(page)
  await expect(related.getByRole('link')).toHaveCount(2)
  await expectNoSidewaysScroll(page)
  for (const [time, caption] of [
    [/11:15:12 AM UTC/, 'Railway arrival at the platform'],
    [/11:15:30 AM UTC/, 'Railway departure from the platform'],
  ] as const) {
    const destination = related.getByRole('link', { name: time })
    await expect(destination).toBeVisible()
    await destination.click()
    await expect(page.getByRole('region', { name: 'Conversation' }).getByText(caption)).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(origin)
  }
})

test('orders and caps eligible Memories, then removes the section when only ineligible Memories remain', async ({ page }) => {
  const source = 'Glider at dusk'
  const close = 'Glider night flight'
  const earlierTie = 'Glider afternoon flight'
  const laterTie = 'Glider early flight'
  const boundary = 'Glider previous dusk'
  const tooLate = 'Glider just too late'
  const hidden = 'Glider private flight'
  const noPhoto = 'Glider without photos'
  const otherChat = 'Glider in another chat'
  const captions = [source, close, earlierTie, laterTie, boundary, tooLate, hidden, noPhoto, otherChat]
  await importChat('Glider club', [
    { when: '09.04.2003, 20:00:00', text: boundary },
    { when: '10.04.2003, 14:00:00', text: earlierTie },
    { when: '10.04.2003, 18:59:00', text: hidden },
    { when: '10.04.2003, 19:29:00', text: noPhoto },
    { when: '10.04.2003, 20:00:00', text: source },
    { when: '10.04.2003, 22:00:00', text: close },
    { when: '11.04.2003, 02:00:00', text: laterTie },
    { when: '11.04.2003, 20:00:01', text: tooLate },
  ])
  await importChat('Another glider club', [{ when: '10.04.2003, 20:00:00', text: otherChat }])

  await page.goto(addPerson(fruit('Plum')))
  await search(page, 'Glider')
  const paths = Object.fromEntries(await Promise.all(captions.map(async (caption) => {
    const path = await cardLink(page, caption).getAttribute('href')
    expect(path).toMatch(/^\/m\//)
    return [caption, path!] as const
  })))
  const hide = (caption: string) => runOwner(['hide', paths[caption]!, '--yes'])
  const photoCode = runOwner(['memory', paths[noPhoto]!]).split('\n').find((line) => line.endsWith('[Photo]'))?.trim().split(/\s+/)[0]
  expect(photoCode).toBeTruthy()
  runOwner(['hide', paths[noPhoto]!, photoCode!, '--yes'])
  hide(hidden)

  const links = relatedMemories(page).getByRole('link')
  const suggestions = async (expected: string[]) => {
    await expect(links).toHaveCount(expected.length)
    for (const [index, path] of expected.entries()) await expect(links.nth(index)).toHaveAttribute('href', path)
  }
  const ties = [paths[earlierTie]!, paths[laterTie]!].sort()
  await page.goto(paths[source]!)
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText(source)).toBeVisible()
  await suggestions([paths[close]!, ...ties])

  hide(close)
  await page.reload()
  await suggestions([...ties, paths[boundary]!])

  for (const caption of [earlierTie, laterTie, boundary]) hide(caption)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText(source)).toBeVisible()
  await expect(relatedMemories(page)).toHaveCount(0)
  for (const caption of [tooLate, otherChat]) {
    await page.goto(paths[caption]!)
    await expect(page.getByRole('region', { name: 'Conversation' }).getByText(caption)).toBeVisible()
    await expect(page.getByRole('figure').getByText('Karpuz')).toBeVisible()
  }
  for (const caption of [hidden, noPhoto]) {
    await page.goto(paths[caption]!)
    await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
  }
})

const owner = createClient(apiUrl, secretKey, { auth: { persistSession: false } })
const memoryKey = (path: string) => decodeURIComponent(path.slice('/m/'.length))

async function setRecordedPlace(path: string, place: string) {
  const written = await owner.from('memories').update({ place }).eq('key', memoryKey(path)).select('id').single()
  expect(written.error).toBeNull()
}

test('matches trimmed recorded place names across dates and chats and prefers place over date', async ({ page }) => {
  const first = 'Umbrellas at the station'
  const nearbyDate = 'Umbrellas return that evening'
  const anotherYear = 'Umbrellas return in spring'
  const otherPlace = 'Umbrellas at a different station'
  await importChat('Umbrella outings', [
    { when: '07.05.2006, 09:00:00', text: first },
    { when: '07.05.2006, 17:00:00', text: nearbyDate },
  ])
  await importChat('Umbrella visits', [
    { when: '17.04.2009, 09:00:00', text: anotherYear },
    { when: '17.04.2009, 19:00:00', text: otherPlace },
  ])

  await page.goto(addPerson(fruit('Cherry')))
  await search(page, 'Umbrellas')
  const origin = (await cardLink(page, first).getAttribute('href'))!
  const local = (await cardLink(page, nearbyDate).getAttribute('href'))!
  const distant = (await cardLink(page, anotherYear).getAttribute('href'))!
  const different = (await cardLink(page, otherPlace).getAttribute('href'))!
  await setRecordedPlace(origin, '  Maple Station\t')
  await setRecordedPlace(local, 'maple station')
  await setRecordedPlace(distant, 'MAPLE STATION')
  await setRecordedPlace(different, 'Maplé Station')

  // With the strip on a month, a related memory of another year keeps the level: the strip goes to
  // the month that holds it, and Back returns to the first month.
  await page.goto(`${origin}?in=2006-05`)
  const links = relatedMemories(page).getByRole('link')
  await expect(links).toHaveCount(2)
  await expect(links).toContainText(['Same recorded place', 'Same recorded place'])
  await expect(links.nth(0)).toHaveAttribute('href', `${local}?in=2006-05`)
  await expect(links.nth(1)).toHaveAttribute('href', `${distant}?in=2006-05`)
  await expect(links.nth(1)).toContainText('Apr 17, 2009')
  await expect(links.nth(1)).toContainText('MAPLE STATION')
  await links.nth(1).click()
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText(anotherYear)).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`${distant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\?in=2009-04$`))
  await page.goBack()
  await expect(links).toHaveCount(2)
  await expect(page).toHaveURL(/\?in=2006-05$/)
})

async function setCoordinates(path: string, latitude: number, longitude: number, photoIndex = 0) {
  const memory = await owner.from('memories').select('id').eq('key', memoryKey(path)).single()
  expect(memory.error).toBeNull()
  const photos = await owner.from('photos').select('id').eq('memory_id', memory.data!.id).order('at').order('seq')
  expect(photos.error).toBeNull()
  const photo = photos.data![photoIndex]
  expect(photo).toBeDefined()
  const saved = await owner.from('photos').update({ latitude, longitude }).eq('id', photo!.id)
  expect(saved.error).toBeNull()
}

test('ranks visible nearby photos between named place and date and drops evidence when a photo is hidden', async ({ page }) => {
  const source = 'Lantern survey'
  const allClues = 'Lantern at the same shelter'
  const dateOnly = 'Lantern at midday'
  const near = 'Lantern across the meridian'
  const tooFar = 'Lantern just beyond reach'
  const partlyHidden = 'Lantern by a locked room'
  await importChat('Lantern watch', [
    { when: '14.07.2014, 08:00:00', text: source },
    { when: '14.07.2014, 11:00:00', text: dateOnly },
    { when: '14.07.2014, 19:00:00', text: allClues },
  ])
  await importChat('Lantern trips', [
    { when: '14.07.2010, 08:00:00', text: near },
    { when: '14.07.2012, 08:00:00', text: tooFar },
    { when: '14.07.2013, 08:00:00', text: partlyHidden },
    { when: '14.07.2013, 08:05:00', text: 'Closing the locked room' },
  ])

  await page.goto(addPerson(fruit('Fig')))
  await search(page, 'Lantern')
  const captions = [source, allClues, dateOnly, near, tooFar, partlyHidden]
  const paths = Object.fromEntries(await Promise.all(captions.map(async (caption) => {
    const path = await cardLink(page, caption).getAttribute('href')
    expect(path).toMatch(/^\/m\//)
    return [caption, path!] as const
  })))
  const origin = paths[source]!
  const hidden = paths[partlyHidden]!
  const named = paths[allClues]!
  await setRecordedPlace(origin, 'Willow Shelter')
  await setRecordedPlace(named, 'Willow Shelter')
  await setRecordedPlace(paths[near]!, '  ')
  await setRecordedPlace(paths[dateOnly]!, '\t')
  await setCoordinates(origin, 0, 179.999)
  await setCoordinates(named, 0, 179.999)
  // 499 m across the antimeridian and just over 500 m in the other direction.
  await setCoordinates(paths[near]!, 0, -179.99651)
  await setCoordinates(paths[tooFar]!, 0, 179.9945)
  await setCoordinates(hidden, 0, 179.9995, 1)

  await page.goto(origin)
  const links = relatedMemories(page).getByRole('link')
  await expect(links).toHaveCount(3)
  await expect(links).toContainText(['Same recorded place', 'Photos taken nearby', 'Photos taken nearby'])
  for (const [index, path] of [named, hidden, paths[near]!].entries()) {
    await expect(links.nth(index)).toHaveAttribute('href', path)
  }
  await expect(links.nth(2)).toContainText('Lantern trips')
  await links.nth(2).click()
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText(near)).toBeVisible()
  await expect(relatedMemories(page).getByRole('link', { name: /Lantern watch/ })).toHaveCount(0)
  await page.goBack()
  await expect(links).toHaveCount(3)

  const locatedPhoto = runOwner(['memory', hidden]).split('\n').filter((line) => line.endsWith('[Photo]')).at(-1)?.trim().split(/\s+/)[0]
  expect(locatedPhoto).toBeTruthy()
  runOwner(['hide', hidden, locatedPhoto!, '--yes'])
  await page.reload()
  await expect(links).toContainText(['Same recorded place', 'Photos taken nearby', 'Same chat, within 24 hours'])
  for (const [index, path] of [named, paths[near]!, paths[dateOnly]!].entries()) {
    await expect(links.nth(index)).toHaveAttribute('href', path)
  }

  await page.goto(hidden)
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText(partlyHidden)).toBeVisible()
  await expect(page.getByRole('group', { name: 'Photos' })).toHaveCount(0)
  await expect(page.getByRole('figure').getByRole('img')).toBeVisible()
  await expect(relatedMemories(page)).toHaveCount(0)

  await page.goto('/')
  await page.getByRole('button', { name: /^Menu/ }).click()
  const savedLanguage = page.waitForResponse((response) => response.url().includes('/rpc/set_my_language'))
  await page.getByRole('button', { name: 'Türkçe' }).click()
  expect((await savedLanguage).ok()).toBe(true)
  await page.goto(origin)
  const turkish = page.getByRole('region', { name: 'Bağlantılı anılar' }).getByRole('link')
  await expect(turkish).toContainText(['Kayıtlı yer aynı', 'Fotoğraflar yakın konumlarda çekilmiş', 'Aynı sohbet, 24 saat içinde'])
})
