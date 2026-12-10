// Add memory (spec 116, ticket 127): the photo form as a popup over the stage, as friends use it. The form's own cases
// (several photos, a failed save, a file that cannot be read, a lost response, the location of a photo) run
// through the popup; its place, focus, keys and history run at phone and PC size. The tests save memories, so they
// run in order, newest dates first.
import { type Browser, type Page, expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { addPerson, allLocated, appUrl, expectNoSidewaysScroll, fruit, older, openPlaces, openWide, ownerCommand, placesBox, stageDate, stagePhoto, strip } from './support.ts'

test.use({ locale: 'en-US', timezoneId: 'Europe/Amsterdam' })
test.describe.configure({ mode: 'serial' })

const photo = '00000004-PHOTO-2016-06-12-20-03-00.jpg'
const otherPhoto = '00000005-PHOTO-2016-06-12-20-04-00.jpg'
const album = 'tests/fixtures/whatsapp-iphone/album'
const sizes = [['on a phone', 390, 844], ['on a PC', 1440, 900]] as const
const added = /^(Add memory|Anı ekle)$/
const addButton = (page: Page) => page.getByRole('button', { name: added })
const popup = (page: Page) => page.getByRole('dialog', { name: added })
const askButton = (page: Page) => page.getByRole('button', { name: 'Ask Ezeli' })
const askBox = (page: Page) => page.getByRole('dialog', { name: 'Ask Ezeli' })
const layer = (page: Page) => page.evaluate(() => history.state?.layer)
const addressOf = (page: Page) => page.evaluate(() => location.pathname + location.search)
const draftOf = (page: Page, name: string) => popup(page).getByRole('group', { name, exact: true })
const save = (draft: ReturnType<typeof draftOf>) => draft.getByRole('button', { name: /^(Save photo|Fotoğrafı kaydet)$/ })

async function openAdd(page: Page) {
  await addButton(page).click()
  await expect(popup(page)).toBeVisible()
  await expect(popup(page).getByRole('button', { name: /^(Close|Kapat)$/ })).toBeFocused()
}

async function windowAt(browser: Browser, width: number, height: number, options: { link?: string; scheme?: 'dark' | 'light'; locale?: string } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, baseURL: appUrl, locale: options.locale ?? 'en-US', timezoneId: 'Europe/Amsterdam', colorScheme: options.scheme ?? 'dark', hasTouch: width < 900 })
  const page = await context.newPage()
  await page.goto(options.link ?? addPerson(fruit('Limon')))
  await expect(stageDate(page)).toBeVisible()
  return { context, page }
}

// A made-up picture of one colour, with the location of a harbour in its file when given.
const picture = (color: string) => sharp({ create: { width: 640, height: 480, channels: 3, background: color } }).jpeg().toBuffer()

const number = (text: string | null) => Number((text ?? '').match(/[\d,]+/)![0].replace(/,/g, ''))

test('a friend adds two photos, a failed save says so, each saved photo opens its memory, and the strip, the count and the header line include it', async ({ browser }) => {
  const caption = fruit('Picnic')
  const uploader = fruit('Limon')
  const { context, page } = await windowAt(browser, 1440, 900, { link: addPerson(uploader) })
  const line = page.locator('header .line')
  const counted = page.getByText(/^[\d,]+ of [\d,]+$/)
  await expect(line).toContainText('memories since')
  await expect(counted).toBeVisible()
  const before = number(await line.textContent())
  expect(number(await counted.textContent())).toBeGreaterThan(0)
  await openAdd(page)

  const invalidGps = await sharp(album + '/' + otherPhoto).withExif({
    IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '91/1 0/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '33/1 21/1 0/1' },
  }).jpeg().toBuffer()
  await popup(page).getByLabel('Choose photos').setInputFiles([
    { name: photo, mimeType: 'image/jpeg', buffer: await readFile(album + '/' + photo) },
    { name: otherPhoto, mimeType: 'image/jpeg', buffer: invalidGps },
  ])
  const first = draftOf(page, photo)
  const remaining = draftOf(page, otherPhoto)
  await first.getByLabel('Date and time taken').fill('2099-06-12T18:30')
  await first.getByLabel('Place', { exact: true }).fill('Pine Grove')
  await first.getByLabel('Comment', { exact: true }).fill(caption)
  await remaining.getByLabel('Date and time taken').fill('2099-06-12T18:35')
  await remaining.getByLabel('Place', { exact: true }).fill('Pine Trail')
  await remaining.getByLabel('Comment', { exact: true }).fill('Five minutes later')
  await page.route('**/rest/v1/rpc/import_photo', (route) =>
    route.fulfill({ status: 503, json: { message: 'Unavailable' } }), { times: 1 })
  await save(first).click()
  await expect(popup(page).getByRole('alert')).toHaveText('Could not save. Try again.')
  await expect(popup(page)).toBeVisible()
  await save(first).click()

  // Another photo waits, so the popup stays; the stage goes to the new memory under it, with everything counted again.
  await expect(stageDate(page)).toHaveText(/Jun(e)? 12, 2099.*6:30 PM/)
  await expect(page.getByText('Pine Grove')).toBeVisible()
  await expect(page.getByText(caption)).toBeVisible()
  await expect(popup(page)).toBeVisible()
  await expect(draftOf(page, photo)).toHaveCount(0)
  expect(await layer(page)).toBe('add')
  const saved = await addressOf(page)
  expect(saved).toMatch(/^\/m\/manual%3A/)
  // Closing it stays on the new memory.
  await page.keyboard.press('Escape')
  await expect(popup(page)).toHaveCount(0)
  await expect.poll(() => layer(page)).toBeUndefined()
  expect(await addressOf(page)).toBe(saved)
  await expect(stageDate(page)).toHaveText(/Jun(e)? 12, 2099.*6:30 PM/)
  await expect(counted).toHaveText(new RegExp(`^${(before + 1).toLocaleString('en-US')} of ${(before + 1).toLocaleString('en-US')}$`))
  await expect(line).toContainText(`${(before + 1).toLocaleString('en-US')} memories since`)

  const friend = await openWide(browser, addPerson(fruit('Karpuz')))
  try {
    // The newest memory is the one just saved: the root opens on it.
    await expect(stageDate(friend.page)).toContainText(/Jun(e)? 12, 2099/)
    await expect(friend.page.getByText(caption)).toBeVisible()
  } finally {
    await friend.context.close()
  }

  // The other photo, its date and its text are still in the form.
  await openAdd(page)
  await expect(draftOf(page, photo)).toHaveCount(0)
  await expect(remaining.getByLabel('Date and time taken')).toHaveValue('2099-06-12T18:35')
  await expect(remaining.getByLabel('Place', { exact: true })).toHaveValue('Pine Trail')
  await expect(remaining.getByLabel('Comment', { exact: true })).toHaveValue('Five minutes later')
  // The last photo saved: the popup leaves through its Back step, and the stage goes to that memory.
  await save(remaining).click()
  await expect(popup(page)).toHaveCount(0)
  await expect.poll(() => layer(page)).toBeUndefined()
  await expect(page.getByText('Five minutes later')).toBeVisible()
  await expect(page.getByText('Pine Trail')).toBeVisible()
  await expect(line).toContainText(`${(before + 2).toLocaleString('en-US')} memories since`)
  await page.goto('/globe')
  await expect(placesBox(page)).toBeVisible()
  await expect(placesBox(page).getByRole('img', { name: 'World map' })).toBeVisible()
  await expect(page.getByRole('button', { name: `Photo sent by ${uploader}`, exact: true })).toHaveCount(0)
  await context.close()
})

test('on a phone a saved photo closes the sheet and the stage goes to its memory', async ({ page }) => {
  const caption = fruit('Plum')
  await page.goto(addPerson(fruit('Erik')))
  await expect(stageDate(page)).toBeVisible()
  await openAdd(page)
  await popup(page).getByLabel('Choose photos').setInputFiles({ name: 'plum.jpg', mimeType: 'image/jpeg', buffer: await picture('#7a3b69') })
  const draft = draftOf(page, 'plum.jpg')
  await draft.getByLabel('Date and time taken').fill('2096-03-04T09:15')
  await draft.getByLabel('Comment', { exact: true }).fill(caption)
  await save(draft).click()
  await expect(popup(page)).toHaveCount(0)
  await expect(page.getByText(caption)).toBeVisible()
  await expect(stageDate(page)).toHaveText(/2096/)
  expect(await layer(page)).toBeUndefined()
  await expectNoSidewaysScroll(page)
  expect(await addressOf(page)).toMatch(/^\/m\/manual%3A/)
})

test('two standalone photos in the same minute are unrelated and the owner can hide one', async ({ page, request }) => {
  await page.goto(addPerson(fruit('Erik')))
  await expect(stageDate(page)).toBeVisible()
  await openAdd(page)
  await popup(page).getByLabel('Choose photos').setInputFiles([album + '/' + photo, album + '/' + otherPhoto])
  const addresses = new Map<string, string>()
  for (const name of [photo, otherPhoto]) {
    if (!(await popup(page).isVisible())) await openAdd(page)
    const draft = draftOf(page, name)
    await draft.getByLabel('Date and time taken').fill('2098-06-12T18:30')
    await draft.getByLabel('Comment', { exact: true }).fill(name)
    await save(draft).click()
    // The popup stays while the other photo waits, and leaves once the last one is saved.
    await expect(draft).toHaveCount(0)
    await expect(popup(page)).toHaveCount(name === photo ? 1 : 0)
    await expect(page.getByText(name, { exact: true })).toBeVisible()
    await expect.poll(() => addressOf(page)).toMatch(/^\/m\/manual%3A/)
    expect([...addresses.values()]).not.toContain(await addressOf(page))
    addresses.set(name, await addressOf(page))
  }
  const target = addresses.get(photo)!
  await page.goto(target)
  const held = (await stagePhoto(page).locator('img').getAttribute('src'))!
  expect((await request.get(held)).ok()).toBe(true)
  await expect(page.getByRole('region', { name: 'Related memories' })).toHaveCount(0)

  const listing = ownerCommand(['memory', target])
  expect(listing.status, listing.stderr).toBe(0)
  const code = listing.stdout.match(/^(\S+).*\[Photo\]/m)?.[1]
  expect(code).toMatch(/^[0-9a-f]{8}$/)
  const hidden = ownerCommand(['hide', target, code!])
  expect(hidden.status, hidden.stdout + hidden.stderr).toBe(0)
  expect(hidden.stdout).toContain('Hidden: 1 message (1 photo')
  expect((await request.get(held)).ok()).toBe(false)

  // Reapplying the mark after the photo is gone must still leave its neighbour alone.
  const reapplied = ownerCommand(['hidden'])
  expect(reapplied.status, reapplied.stderr).toBe(0)
  await page.goto(target)
  await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
  await page.goto(addresses.get(otherPhoto)!)
  await expect(page.getByText(otherPhoto, { exact: true })).toBeVisible()
})

test('a standalone photo appears on the globe only after publication and disappears after hiding', async ({ page, browser, request }) => {
  const uploader = fruit('Melon')
  const name = 'harbor.jpg'
  const highlight = fruit('Harbor')
  const original = await sharp(album + '/' + photo).withExif({
    IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '35/1 10/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '33/1 21/1 0/1' },
  }).jpeg().toBuffer()

  await page.goto(addPerson(uploader))
  await expect(stageDate(page)).toBeVisible()
  await openAdd(page)
  await popup(page).getByLabel('Choose photos').setInputFiles({ name, mimeType: 'image/jpeg', buffer: original })
  const draft = draftOf(page, name)
  await draft.getByLabel('Date and time taken').fill('2097-06-12T19:45')
  await draft.getByLabel('Place', { exact: true }).fill('Harbor walk')
  await draft.getByLabel('Comment', { exact: true }).fill(highlight)
  const saveButton = save(draft)

  const friend = await openWide(browser, addPerson(fruit('Lime')))
  const pin = friend.page.getByRole('button', { name: `Photo sent by ${uploader}`, exact: true })
  let published: string | undefined
  const hidePublished = () => {
    if (!published) return
    const hidden = ownerCommand(['hide', published, '--yes'])
    expect(hidden.status, hidden.stderr).toBe(0)
    published = undefined
  }
  try {
    const publish = '**/rest/v1/rpc/import_photo'
    // The WebPs reached storage, but publication did not. No one else can see a pin.
    await page.route(publish, (route) => route.fulfill({ status: 503, json: { message: 'Unavailable' } }), { times: 1 })
    await saveButton.click()
    await expect(popup(page).getByRole('alert')).toHaveText('Could not save. Try again.')
    await openPlaces(friend.page)
    await expect(friend.page.getByText('No located photos yet')).toBeVisible()
    await expect(pin).toHaveCount(0)

    // Lose the response this time after the real server commits. Its next retry must stay idempotent.
    await page.route(publish, async (route) => {
      const response = await route.fetch()
      expect(response.ok()).toBe(true)
      published = `manual:${route.request().postDataJSON().p_id}`
      await route.fulfill({ status: 503, json: { message: 'Unavailable' } })
    }, { times: 1 })
    await saveButton.click()
    await expect(popup(page).getByRole('alert')).toHaveText('Could not save. Try again.')
    await saveButton.click()
    await expect(popup(page)).toHaveCount(0)
    await expect(page.getByText('Harbor walk')).toBeVisible()
    const address = await addressOf(page)

    await friend.page.goto(address!)
    await expect(stageDate(friend.page)).toContainText(/Jun 12, 2097/)
    const located = allLocated(friend.page)
    await openPlaces(friend.page)
    const photos = await (await located).json()
    expect(photos).toHaveLength(1)
    expect(photos[0]).toMatchObject({ display_name: uploader, longitude: 33.35 })
    expect(photos[0].latitude).toBeCloseTo(35.166667, 6)
    await expect(pin).toHaveCount(1)
    await pin.click()
    const preview = friend.page.getByRole('link', { name: new RegExp(`Open photo sent by ${uploader}$`) })
    const thumbnail = preview.getByRole('img')
    await expect(thumbnail).toHaveAttribute('src', /-thumb[.]webp/)
    const thumbnailUrl = (await thumbnail.getAttribute('src'))!
    await preview.click()
    await expect(friend.page).toHaveURL(new URL(address!, friend.page.url()).href)
    await expect(placesBox(friend.page)).toHaveCount(0)
    const viewingImage = stagePhoto(friend.page).getByRole('img', { name: `Photo sent by ${uploader}`, exact: true })
    await expect(viewingImage).toHaveAttribute('src', /-view[.]webp/)
    const variantUrls = [(await viewingImage.getAttribute('src'))!, thumbnailUrl]
    for (const url of variantUrls) {
      const asset = await request.get(url)
      expect(asset.ok()).toBe(true)
      const metadata = await sharp(await asset.body()).metadata()
      expect(metadata.format).toBe('webp')
      expect(metadata.exif).toBeUndefined()
      expect(metadata.xmp).toBeUndefined()
    }
    await expect(friend.page.getByRole('heading', { level: 1 })).toHaveText(/Jun 12, 2097.*7:45 PM/)
    await expect(friend.page.getByText('Harbor walk')).toBeVisible()
    await expect(friend.page.getByText(highlight, { exact: true })).toHaveCount(1)

    hidePublished()
    await openPlaces(friend.page)
    await expect(friend.page.getByText('No located photos yet')).toBeVisible()
    await expect(pin).toHaveCount(0)
  } finally {
    try {
      hidePublished()
    } finally {
      await friend.context.close()
    }
  }
})

for (const [where, width, height] of sizes) {
  test(`${where}: the button is at the right of the strip's top row, and the popup opens in its place, holds the focus and is one Back step`, async ({ browser }) => {
    const { context, page } = await windowAt(browser, width, height)
    const wide = width >= 900
    const stripBox = (await strip(page).boundingBox())!
    const add = (await addButton(page).boundingBox())!
    // At the right of the top row: after the count, on the row's line, and at least 44 px on a phone.
    const count = (await page.getByText(/^[\d,]+ of [\d,]+$/).boundingBox())!
    expect(add.x).toBeGreaterThanOrEqual(count.x + count.width - 1)
    expect(add.x + add.width).toBeLessThanOrEqual(width - (wide ? 63 : 15))
    expect(add.y).toBeGreaterThanOrEqual(stripBox.y)
    expect(add.y + add.height).toBeLessThanOrEqual(stripBox.y + 60)
    if (!wide) expect(Math.min(add.width, add.height)).toBeGreaterThanOrEqual(44)
    await expect(addButton(page)).toHaveAttribute('aria-expanded', 'false')

    const address = await addressOf(page)
    const entries = await page.evaluate(() => history.length)
    await openAdd(page)
    await expect(addButton(page)).toHaveAttribute('aria-expanded', 'true')
    expect(await layer(page)).toBe('add')
    expect(await page.evaluate(() => history.length)).toBe(entries + 1)
    const box = (await popup(page).boundingBox())!
    // Wide: above the strip. Narrow: a sheet at the foot of the window, over the strip.
    if (wide) expect(box.y + box.height).toBeLessThanOrEqual(stripBox.y)
    else expect(box.y + box.height).toBe(height - 8)
    expect(box.y).toBeGreaterThanOrEqual(wide ? 72 : 64)
    if (wide) {
      // Above the strip at the bottom right, 400 px wide, as far from the side as the strip's content.
      expect(Math.abs(box.x + box.width - (width - 64))).toBeLessThanOrEqual(1)
      expect(box.width).toBe(400)
    } else {
      // A sheet, 8 px from the sides.
      expect(box.x).toBe(8)
      expect(box.width).toBe(width - 16)
    }
    await expectNoSidewaysScroll(page)

    // The focus stays inside, forwards and backwards.
    await popup(page).getByLabel('Choose photos').setInputFiles({ name: 'one.jpg', mimeType: 'image/jpeg', buffer: await picture('#3b6d7a') })
    await expect(draftOf(page, 'one.jpg')).toBeVisible()
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      expect(await popup(page).evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true)
    }

    // Escape closes it and the focus goes back to the button; the stage has not moved.
    await page.keyboard.press('Escape')
    await expect(popup(page)).toHaveCount(0)
    await expect(addButton(page)).toBeFocused()
    expect(await layer(page)).toBeUndefined()
    expect(await addressOf(page)).toBe(address)
    expect(await page.evaluate(() => history.length)).toBe(entries + 1)

    // The photo and what is typed are still there when it is opened again.
    await openAdd(page)
    await draftOf(page, 'one.jpg').getByLabel('Place', { exact: true }).fill('Kept place')
    await draftOf(page, 'one.jpg').getByLabel('Comment', { exact: true }).fill('Kept words')
    await popup(page).getByRole('button', { name: 'Close' }).click()
    await expect(popup(page)).toHaveCount(0)
    await openAdd(page)
    await expect(draftOf(page, 'one.jpg').getByLabel('Place', { exact: true })).toHaveValue('Kept place')
    await expect(draftOf(page, 'one.jpg').getByLabel('Comment', { exact: true })).toHaveValue('Kept words')

    // Back is one step: it closes the popup and nothing else; Forward opens it again; the button closes it too.
    await page.goBack()
    await expect(popup(page)).toHaveCount(0)
    expect(await addressOf(page)).toBe(address)
    await page.goForward()
    await expect(popup(page)).toBeVisible()
    await expect(draftOf(page, 'one.jpg').getByLabel('Comment', { exact: true })).toHaveValue('Kept words')
    // The button closes it too where the popup leaves it in reach.
    await (wide ? addButton(page) : popup(page).getByRole('button', { name: 'Close' })).click()
    await expect(popup(page)).toHaveCount(0)
    expect(await layer(page)).toBeUndefined()

    // A reload closes it, and the stage stays where it was.
    await openAdd(page)
    await page.reload()
    await expect(stageDate(page)).toBeVisible()
    await expect(popup(page)).toHaveCount(0)
    expect(await addressOf(page)).toBe(address)
    expect(await layer(page)).toBeUndefined()
    await context.close()
  })
}

test('on a PC Escape leaves the popup alone while the full-screen photo is over it, and the popup and Ask Ezeli leave each other first', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 1440, 900)
  await openAdd(page)
  await stagePhoto(page).click()
  const viewer = page.getByRole('dialog', { name: 'Photo' })
  await expect(viewer).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  await expect(popup(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(popup(page)).toHaveCount(0)

  // Ask Ezeli over Add memory, and the other way: one popup at a time, and one Back leaves the last.
  const address = await addressOf(page)
  const depth = await page.evaluate(() => (history.state?.depth ?? 0))
  await askButton(page).click()
  await expect(askBox(page)).toBeVisible()
  await openAdd(page)
  await expect(askBox(page)).toHaveCount(0)
  expect(await layer(page)).toBe('add')
  await askButton(page).click()
  await expect(askBox(page)).toBeVisible()
  await expect(popup(page)).toHaveCount(0)
  expect(await layer(page)).toBe('ask')
  await page.goBack()
  await expect(askBox(page)).toHaveCount(0)
  await expect(popup(page)).toHaveCount(0)
  expect(await layer(page)).toBeUndefined()
  expect(await page.evaluate(() => (history.state?.depth ?? 0))).toBe(depth)
  expect(await addressOf(page)).toBe(address)
  await context.close()
})

test('on a PC the stage moves on under the popup, and closing it stays on the memory now on show', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 1440, 900)
  for (const how of ['its button', 'Escape', 'Back']) {
    await page.goto('/')
    await expect(stageDate(page)).toBeVisible()
    const first = await addressOf(page)
    await openAdd(page)
    await older(page).click()
    await expect.poll(() => addressOf(page), how).not.toBe(first)
    const at = await addressOf(page)
    if (how === 'its button') await popup(page).getByRole('button', { name: 'Close' }).click()
    else if (how === 'Escape') await page.keyboard.press('Escape')
    else await page.goBack()
    await expect(popup(page), how).toHaveCount(0)
    await expect.poll(() => layer(page), how).toBeUndefined()
    expect(await addressOf(page), how).toBe(at)
    await expect(page.getByRole('region', { name: 'Conversation' })).toBeVisible()
  }
  await context.close()
})

test('the old import address opens the stage with the popup open, and Back closes it', async ({ page }) => {
  await page.goto(addPerson(fruit('Limon')))
  await expect(stageDate(page)).toBeVisible()
  await page.goto('/import')
  await expect(popup(page)).toBeVisible()
  await expect(stageDate(page)).toBeVisible()
  await expect.poll(() => addressOf(page)).toBe('/')
  expect(await layer(page)).toBe('add')
  await page.goBack()
  await expect(popup(page)).toHaveCount(0)
  expect(await addressOf(page)).toBe('/')
})

test('a file that cannot be read says so and can be removed, and the popup says its words in Turkish', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 1440, 900, { locale: 'tr-TR' })
  await openAdd(page)
  await expect(popup(page).getByRole('heading', { name: 'Anı ekle' })).toBeVisible()
  await popup(page).getByLabel('Fotoğraf seç').setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('this is not a picture') })
  const draft = draftOf(page, 'broken.jpg')
  await draft.getByLabel('Çekildiği tarih ve saat').fill('2095-01-02T10:00')
  await expect(draft.getByLabel('Yer', { exact: true })).toBeVisible()
  await expect(draft.getByLabel('Yorum', { exact: true })).toBeVisible()
  await save(draft).click()
  await expect(popup(page).getByRole('alert')).toHaveText('Bu fotoğraf okunamadı. JPG, PNG veya WebP dosyası dene.')
  await expect(popup(page)).toBeVisible()
  await draft.getByRole('button', { name: 'Vazgeç' }).click()
  await expect(draft).toHaveCount(0)
  await popup(page).getByRole('button', { name: 'Kapat' }).click()
  await expect(popup(page)).toHaveCount(0)
  await context.close()
})

test('with many people, a Turkish window and a form full of photos, nothing overlaps, is cut off or scrolls sideways', async ({ browser }) => {
  for (const width of [320, 390, 900, 1440]) {
    const { context, page } = await windowAt(browser, width, width < 900 ? 700 : 900, { locale: 'tr-TR', link: addPerson(fruit('Karpuz')) })
    const row = page.getByRole('group', { name: 'Kimin anıları' })
    await expect.poll(() => row.getByRole('button').count()).toBeGreaterThan(8)
    await expect(addButton(page)).toBeInViewport({ ratio: 1 })
    const boxes = await Promise.all([addButton(page), page.getByRole('button', { name: 'Oynat' }), page.locator('.ts-count'), row].map(async (each) => (await each.boundingBox())!))
    // No two of the add button, play, the count and the scope row overlap.
    for (const [i, one] of boxes.entries()) {
      for (const other of boxes.slice(i + 1)) {
        const apart = one.x + one.width <= other.x + 1 || other.x + other.width <= one.x + 1 || one.y + one.height <= other.y + 1 || other.y + other.height <= one.y + 1
        expect(apart, `${JSON.stringify(one)} over ${JSON.stringify(other)} at ${width}`).toBe(true)
      }
    }
    await expectNoSidewaysScroll(page)
    await openAdd(page)
    await popup(page).getByLabel('Fotoğraf seç').setInputFiles(['one.jpg', 'two.jpg', 'three.jpg'].map((name) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.alloc(0) })))
    await expect(popup(page).getByRole('group')).toHaveCount(3)
    await expectNoSidewaysScroll(page)
    const dialog = (await popup(page).boundingBox())!
    expect(dialog.x).toBeGreaterThanOrEqual(0)
    expect(dialog.x + dialog.width).toBeLessThanOrEqual(width)
    expect(await popup(page).locator('.add-body').evaluate((body) => body.scrollWidth <= body.clientWidth)).toBe(true)
    // Every control is inside the sheet's width and at least 44 px high.
    for (const control of await popup(page).locator('input:not([type=file]), textarea, button, .add-pick').all()) {
      if (!(await control.isVisible())) continue
      const at = (await control.boundingBox())!
      expect(at.x + at.width).toBeLessThanOrEqual(dialog.x + dialog.width)
      expect(at.height).toBeGreaterThanOrEqual(width < 900 ? 44 : 36)
    }
    await context.close()
  }
})

// The pictures for the pull request, on the made-up chats: EVIDENCE=1 pnpm exec playwright test add-memory -g pictures
// writes docs/evidence/add-127-*.png.
for (const [where, width, height] of sizes) {
  for (const scheme of ['dark', 'light'] as const) {
    test(`pictures: ${where} ${scheme}`, async ({ browser }) => {
      test.skip(!process.env.EVIDENCE, 'only when the pictures are made')
      const name = where === 'on a phone' ? 'phone' : 'desktop'
      const { context, page } = await windowAt(browser, width, height, { scheme })
      await page.getByRole('link', { name: 'Limon' }).first().isVisible()
      await openAdd(page)
      await page.waitForTimeout(500)
      await page.screenshot({ path: `docs/evidence/add-127-empty-${name}-${scheme}.png` })
      await popup(page).getByLabel('Choose photos').setInputFiles([
        { name: 'harbor.jpg', mimeType: 'image/jpeg', buffer: await picture('#b97e54') },
        { name: 'orchard.jpg', mimeType: 'image/jpeg', buffer: await picture('#5f8f5a') },
      ])
      const first = draftOf(page, 'harbor.jpg')
      await first.getByLabel('Date and time taken').fill('2094-06-12T18:30')
      await first.getByLabel('Place', { exact: true }).fill('Harbor walk')
      await first.getByLabel('Comment', { exact: true }).fill('Fruit boats at the pier')
      await page.waitForTimeout(500)
      await page.screenshot({ path: `docs/evidence/add-127-filled-${name}-${scheme}.png` })
      await context.close()
    })
  }
}
