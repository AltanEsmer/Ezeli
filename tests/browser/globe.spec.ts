// Places (spec 116, ticket 126): the small globe beside the date and the full globe it opens over the stage, as
// friends use them. The mechanics of the overlay (focus, keys, history) run at both sizes on an archive with no
// located photo; then two made-up chats with photo locations are imported and the map, the markers, the choices and
// the small globe are looked at. The tests share that data, so they run in order.
import { type Browser, type Page, expect, test } from '@playwright/test'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { addPerson, allLocated, apiUrl, appUrl, expectNoSidewaysScroll, fruit, older, openPlaces, ownerCommand, placesBox, placesButton, publishableKey, stageDate, stagePhoto, strip } from './support.ts'

test.use({ locale: 'en-US' })
test.describe.configure({ mode: 'serial' })

const sizes = [['on a phone', 390, 844], ['on a PC', 1440, 900]] as const
const lit = "Open Places: the globe shows this memory's place"
const map = (page: Page) => placesBox(page).getByRole('img', { name: 'World map' })
const mini = (page: Page) => page.locator('.globe-mini')
const pins = (page: Page) => placesBox(page).locator('.globe-pin')
// Where the small globe is turned to: "longitude,latitude", to one decimal.
const turnedTo = async (page: Page) => (await mini(page).locator('svg').getAttribute('data-at'))!
const addressOf = (page: Page) => page.evaluate(() => location.pathname + location.search)

async function windowAt(browser: Browser, width: number, height: number, link = addPerson(fruit('Limon')), colorScheme: 'dark' | 'light' = 'dark') {
  const context = await browser.newContext({ viewport: { width, height }, baseURL: appUrl, locale: 'en-US', colorScheme, hasTouch: width < 900 })
  const page = await context.newPage()
  await page.goto(link)
  await expect(stageDate(page)).toBeVisible()
  return { context, page, link }
}

// A chat of the weekend fixture whose photos carry GPS: [file, colour, latitude, longitude] in degrees, minutes and
// seconds ("35/1 10/1 0/1" is 35 degrees 10 minutes north). `extra` adds a line (a photo of another sender) to the chat.
type Located = readonly [file: string, color: string, latitude: string, longitude: string]
async function importLocated(chat: string, photos: readonly Located[], extra?: string) {
  const folder = mkdtempSync(join(tmpdir(), 'ezeli-places-'))
  try {
    cpSync('tests/fixtures/whatsapp-iphone/weekend', folder, { recursive: true })
    if (extra) {
      const chatFile = join(folder, '_chat.txt')
      writeFileSync(chatFile, readFileSync(chatFile, 'utf8').replace('[14.07.2023, 21:12:00]', `${extra}\n[14.07.2023, 21:12:00]`))
    }
    for (const [file, color, latitude, longitude] of photos) {
      await sharp({ create: { width: 640, height: 480, channels: 3, background: color } })
        .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: latitude, GPSLongitudeRef: 'E', GPSLongitude: longitude } })
        .jpeg().toFile(join(folder, file))
    }
    const result = ownerCommand(['import', folder, '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', chat])
    expect(result.status, result.stderr).toBe(0)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
// Three photos in one memory: two at 35 N 33 E (Limon's and Karpuz's), one at 39 N 26 E (Fıstık's, the third).
const harbours = () => importLocated('Two Harbours', [
  ['00000007-PHOTO-2023-07-14-20-58-11.jpg', '#706543', '35/1 0/1 0/1', '33/1 0/1 0/1'],
  ['00000009-PHOTO-2023-07-14-21-10-05.jpg', '#b97e54', '35/1 0/1 0/1', '33/1 0/1 0/1'],
  ['00000023-PHOTO-2023-07-14-21-11-00.jpg', '#825972', '39/1 0/1 0/1', '26/1 0/1 0/1'],
], '[14.07.2023, 21:11:00] Fıstık F: <attached: 00000023-PHOTO-2023-07-14-21-11-00.jpg>')
let harboursPath = ''
// Chooses Fıstık's photo at the cluster: Places closes and the memory opens with that photo on show (the third).
async function chooseFistik(page: Page) {
  await openPlaces(page)
  await placesBox(page).getByRole('button', { name: '3 photos in this area' }).click()
  await expect(placesBox(page).getByRole('link', { name: /Open photo sent by/ })).toHaveCount(3)
  await placesBox(page).getByRole('link', { name: 'Open photo sent by Fıstık' }).click()
  await expect(placesBox(page)).toHaveCount(0)
  await expect(stagePhoto(page)).toHaveAccessibleName('Open photo 3')
  harboursPath = await page.evaluate(() => location.pathname)
}

test('the small globe is on the stage at once, the map loads when needed and the empty state says so in either language', async ({ page }) => {
  const origins = new Set<string>()
  const queries: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http')) origins.add(url.origin)
    if (request.url().includes('/rest/v1/located_photos?select=*')) queries.push(request.url())
  })
  await page.goto(addPerson(fruit('Limon')))
  await expect(stageDate(page)).toBeVisible()
  await expect(placesButton(page)).toHaveAccessibleName('Open Places')
  expect(queries).toEqual([])
  await expect(page).toHaveURL(/\/$/)
  await openPlaces(page)
  await expect(map(page)).toBeVisible()
  await expect(placesBox(page).getByText('0 located photos')).toBeVisible()
  await expect(placesBox(page).getByText('No located photos yet')).toBeVisible()
  expect(queries.length).toBeGreaterThan(0)
  await expectNoSidewaysScroll(page)
  // Nothing was asked of a map provider (or of any other site): the shapes ship with the app.
  expect([...origins].sort()).toEqual([new URL(appUrl).origin, new URL(apiUrl).origin].sort())
  await page.keyboard.press('Escape')
  await expect(placesBox(page)).toHaveCount(0)

  await page.getByRole('button', { name: /^Menu:/ }).click()
  await page.getByRole('button', { name: 'Türkçe' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Kapat' }).click()
  await expect(placesButton(page)).toHaveAccessibleName('Yerleri aç')
  await openPlaces(page)
  await expect(placesBox(page).getByText('Henüz konumu bilinen fotoğraf yok')).toBeVisible()
  await expect(placesBox(page).getByText('Konumu bilinen 0 fotoğraf')).toBeVisible()
  await expectNoSidewaysScroll(page)
})

test('the stage is not held up by the map code, and a map that cannot load leaves a way back', async ({ page }) => {
  let release = () => {}
  const gate = new Promise<void>((resolve) => { release = resolve })
  const stageShown: boolean[] = []
  await page.route('**/src/Atlas.tsx*', async (route) => {
    stageShown.push(await stageDate(page).isVisible())
    await gate
    await route.continue()
  })
  await page.goto(addPerson(fruit('Limon')))
  await expect(stageDate(page)).toBeVisible()
  await expect(placesButton(page)).toBeVisible()
  await expect(mini(page).locator('svg')).toHaveCount(0)
  await expect.poll(() => stageShown.length).toBeGreaterThan(0)
  expect(stageShown.every(Boolean)).toBe(true)
  release()
  await expect(mini(page).locator('svg')).toBeVisible()
  await page.unroute('**/src/Atlas.tsx*')

  // The map's code does not come: the stage stays, and Places says so with a way back.
  await page.route('**/src/Atlas.tsx*', (route) => route.abort())
  await page.goto('/')
  await expect(stageDate(page)).toBeVisible()
  const date = await stageDate(page).textContent()
  await openPlaces(page)
  await expect(placesBox(page).getByText('Could not load the globe')).toBeVisible()
  await placesBox(page).getByRole('button', { name: 'Back to the memory' }).click()
  await expect(placesBox(page)).toHaveCount(0)
  await expect(stageDate(page)).toHaveText(date!)
  await page.unroute('**/src/Atlas.tsx*')

  // The data does not come: the same.
  await page.route('**/rest/v1/located_photos?select=*', (route) => route.fulfill({ status: 500, json: { message: 'Unavailable' } }))
  await page.goto('/')
  await openPlaces(page)
  await expect(placesBox(page).getByText('Could not load the globe')).toBeVisible()
  await expect(placesBox(page).getByRole('button', { name: 'Try again' })).toBeVisible()
  await placesBox(page).getByRole('button', { name: 'Back to the memory' }).click()
  await expect(placesBox(page)).toHaveCount(0)
  await expect(stageDate(page)).toHaveText(date!)
  await expect(placesButton(page)).toBeFocused()
})

for (const [where, width, height] of sizes) {
  test.describe(`Places ${where}`, () => {
    test('opens as one history entry over the stage, holds the focus, and Escape, Back, the button and the dimmed page close it without moving the stage', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      const open = await page.evaluate(() => history.length)
      await older(page).click()
      await expect.poll(() => addressOf(page)).not.toBe('/')
      const address = await addressOf(page)
      const date = (await stageDate(page).textContent())!
      const entries = await page.evaluate(() => history.length)
      expect(entries).toBe(open)

      await openPlaces(page)
      expect(await page.evaluate(() => history.length)).toBe(entries + 1)
      await expect(placesButton(page)).toHaveAttribute('aria-expanded', 'true')
      await expect(placesBox(page).getByRole('button', { name: 'Close' })).toBeFocused()
      // The overlay (a sheet on a phone) fits the window and nothing scrolls sideways.
      const box = (await placesBox(page).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.y + box.height).toBeLessThanOrEqual(height)
      if (width >= 900) expect(box.width).toBeLessThan(width - 90)
      else expect(box.width).toBeGreaterThan(width - 20)
      await expectNoSidewaysScroll(page)

      // Tab stays inside, both ways.
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab')
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
      }
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Shift+Tab')
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
      }
      // The arrow keys belong to the map, not to the memories behind it.
      await map(page).press('ArrowLeft')
      await expect(stageDate(page)).toHaveText(date)

      // Back closes it; Forward opens it again; a reload closes it.
      await page.goBack()
      await expect(placesBox(page)).toHaveCount(0)
      await expect(stageDate(page)).toHaveText(date)
      expect(await addressOf(page)).toBe(address)
      await expect(placesButton(page)).toBeFocused()
      await page.goForward()
      await expect(placesBox(page)).toBeVisible()
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await expect(placesBox(page)).toHaveCount(0)
      await expect(stageDate(page)).toHaveText(date)
      expect(await addressOf(page)).toBe(address)

      await openPlaces(page)
      await page.keyboard.press('Escape')
      await expect(placesBox(page)).toHaveCount(0)
      await expect(placesButton(page)).toBeFocused()
      await openPlaces(page)
      await placesBox(page).getByRole('button', { name: 'Close' }).click()
      await expect(placesBox(page)).toHaveCount(0)
      await openPlaces(page)
      await page.mouse.click(4, 4)
      await expect(placesBox(page)).toHaveCount(0)
      await expect(stageDate(page)).toHaveText(date)
      expect(await addressOf(page)).toBe(address)
      expect(await page.evaluate(() => history.length)).toBe(entries + 1)
      await context.close()
    })

    test('the small globe sits beside the date, the place and the facts without overlapping, in both languages and both themes', async ({ browser }) => {
      for (const scheme of ['dark', 'light'] as const) {
        const { context, page } = await windowAt(browser, width, height, addPerson(fruit('Limon')), scheme)
        const widths = width >= 900 ? [1440, 1180, 900] : [390, 320]
        for (const language of ['en', 'tr'] as const) {
          if (language === 'tr') {
            await page.getByRole('button', { name: /^Menu:/ }).click()
            await page.getByRole('button', { name: 'Türkçe' }).click()
            await page.getByRole('dialog').getByRole('button', { name: 'Kapat' }).click()
          }
          for (const each of widths) {
            await page.setViewportSize({ width: each, height })
            const globe = (await placesButton(page).boundingBox())!
            expect(globe.width).toBe(each >= 900 ? 96 : 72)
            expect(globe.height).toBe(globe.width)
            expect(globe.x + globe.width).toBeLessThanOrEqual(each)
            for (const text of [stageDate(page), page.locator('.when .place'), page.locator('.when .facts')]) {
              const other = (await text.boundingBox())!
              const apart = other.x + other.width <= globe.x + 1 || globe.x + globe.width <= other.x + 1 || other.y + other.height <= globe.y + 1 || globe.y + globe.height <= other.y + 1
              expect(apart).toBe(true)
            }
            await expectNoSidewaysScroll(page)
          }
        }
        await context.close()
      }
    })
  })
}

test('the old globe address opens the stage with Places open', async ({ page }) => {
  await page.goto(addPerson(fruit('Limon')))
  await expect(stageDate(page)).toBeVisible()
  await page.goto('/globe')
  await expect(placesBox(page)).toBeVisible()
  await expect(map(page)).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await expect(stageDate(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(placesBox(page)).toHaveCount(0)
  await expect(stageDate(page)).toBeVisible()
})

// The map moves as it did on its page: drag, wheel, pinch, the buttons and the keys.
test('the map drags, zooms with the wheel, a pinch and the buttons, and answers the arrow keys, Reset and Next location', async ({ page, context }) => {
  await harbours()
  await page.goto(addPerson(fruit('Limon')))
  await expect(stageDate(page)).toBeVisible()
  await openPlaces(page)
  const box = placesBox(page)
  const zoomIn = box.getByRole('button', { name: 'Zoom in' })
  const zoomOut = box.getByRole('button', { name: 'Zoom out' })
  const reset = box.getByRole('button', { name: 'Reset view' })
  await expect(box.getByText('3 located photos')).toBeVisible()
  await expect(zoomOut).toBeDisabled()
  const cluster = box.getByRole('button', { name: '3 photos in this area' })
  await expect(cluster).toBeVisible()

  // The buttons, and the wheel.
  await zoomIn.click()
  await expect(zoomOut).toBeEnabled()
  await zoomOut.click()
  await expect(zoomOut).toBeDisabled()
  const frame = (await map(page).boundingBox())!
  const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height / 2]
  // (Not over the marker, which is a button of its own.)
  await page.mouse.move(frame.x + 30, y)
  await page.mouse.wheel(0, -300)
  await expect(zoomOut).toBeEnabled()
  await reset.click()
  await expect(zoomOut).toBeDisabled()
  // A pinch: two touches moving apart (beside the marker, which is a button of its own).
  const touch = await context.newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: frame.x + 40, y: y - 20, id: 1 }, { x: frame.x + 40, y: y + 20, id: 2 }] })
  for (const spread of [40, 70, 100]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: frame.x + 40, y: y - spread, id: 1 }, { x: frame.x + 40, y: y + spread, id: 2 }] })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(zoomOut).toBeEnabled()
  await reset.click()
  // A drag: the globe turns under the pointer, and the marker with it.
  await zoomIn.click()
  const held = (await cluster.boundingBox())!
  await page.mouse.move(frame.x + 30, y)
  await page.mouse.down()
  await page.mouse.move(frame.x + 90, y, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await cluster.boundingBox())?.x ?? held.x).not.toBeCloseTo(held.x, -1)
  await reset.click()

  // Zoomed far in, a key turns the globe and tells the shared place from the other one.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (let step = 0; step < 3; step++) await zoomIn.click()
  await map(page).press('ArrowLeft')
  const shared = box.getByRole('button', { name: '2 photos in this area' })
  await expect(shared).toBeVisible()
  await shared.click()
  await expect(box.getByRole('link', { name: /Open photo sent by/ })).toHaveCount(2)
  await expect(box.getByRole('link', { name: 'Open photo sent by Limon' })).toBeVisible()
  await expect(box.getByRole('link', { name: 'Open photo sent by Fıstık' })).toHaveCount(0)
  // The photos of the marker are tiles side by side under a line that counts them, each with its sender under it.
  await expect(box.getByRole('region', { name: '2 photos in this area' }).getByRole('heading')).toBeVisible()
  const tiles = await box.getByRole('link', { name: /Open photo sent by/ }).evaluateAll((links) => links.map((link) => link.getBoundingClientRect().y))
  expect(tiles[0]).toBe(tiles[1])
  await expect(box.getByRole('link', { name: 'Open photo sent by Limon' }).getByText('Limon', { exact: true })).toBeVisible()

  // Next location goes to the other place; Reset goes back to the whole globe and clears the choice.
  await box.getByRole('button', { name: 'Next location' }).click()
  await expect(box.getByRole('button', { name: 'Photo sent by Fıstık' })).toBeVisible()
  await reset.click()
  await expect(box.getByRole('link', { name: /Open photo sent by/ })).toHaveCount(0)
  await expect(cluster).toBeVisible()
})

for (const [where, width, height] of sizes) {
  test(`choosing a photo in Places ${where} closes it and opens its memory on the stage with that photo on show; the small globe turns there`, async ({ browser }) => {
    const { context, page } = await windowAt(browser, width, height)
    const date = (await stageDate(page).textContent())!
    const depth = await page.evaluate(() => history.state?.depth ?? 0)
    await expect(placesButton(page)).toHaveAccessibleName('Open Places')
    await chooseFistik(page)
    // The choice left through the Back step: the stage entry is the one it was, now showing the memory.
    expect(await page.evaluate(() => [history.state?.depth ?? 0, history.state?.layer])).toEqual([depth, undefined])
    expect(await page.evaluate(() => location.pathname)).toMatch(/^\/m\//)
    expect(await stageDate(page).textContent()).not.toBe(date)
    await expect(page.getByRole('region', { name: 'Conversation' })).toBeVisible()
    await expect(placesButton(page)).toHaveAccessibleName(lit)
    await expect(mini(page).locator('.globe-dot')).toHaveCount(1)
    await expect.poll(() => turnedTo(page)).toBe('26.0,39.0')
    await expectNoSidewaysScroll(page)
    // Places opened again shows the same markers; the stage is where it was.
    await openPlaces(page)
    await expect(placesBox(page).getByRole('button', { name: '3 photos in this area' })).toBeVisible()
    await page.keyboard.press('Escape')
    expect(await page.evaluate(() => location.pathname)).toBe(harboursPath)
    // A photo of the memory already on show: that photo comes on show and nothing else changes.
    await page.getByRole('group', { name: 'Photos' }).getByRole('button', { name: 'Open photo 1' }).click()
    await expect.poll(() => turnedTo(page)).toBe('33.0,35.0')
    const here = harboursPath
    await chooseFistik(page)
    expect(harboursPath).toBe(here)
    await expect.poll(() => turnedTo(page)).toBe('26.0,39.0')
    expect(await page.evaluate(() => [history.state?.depth ?? 0, history.state?.layer])).toEqual([depth, undefined])
    await context.close()
  })
}

test('the small globe turns to the photo on show, lights its marker, and lands at once with less motion; a memory without a location lights none', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 1440, 900)
  await page.goto(harboursPath)
  await expect(stageDate(page)).toBeVisible()
  const photos = page.getByRole('group', { name: 'Photos' })
  await expect(placesButton(page)).toHaveAccessibleName(lit)
  await expect.poll(() => turnedTo(page)).toBe('33.0,35.0')
  // Every change of where it is turned to, as it is made.
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { turns: string[] }).turns = seen
    new MutationObserver((records) => { for (const record of records) seen.push((record.target as Element).getAttribute('data-at')!) })
      .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-at'] })
  })
  const turns = () => page.evaluate(() => (window as unknown as { turns: string[] }).turns)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await photos.getByRole('button', { name: 'Open photo 3' }).click()
  await expect.poll(() => turnedTo(page)).toBe('26.0,39.0')
  expect(await turns()).toEqual(['26.0,39.0'])
  await photos.getByRole('button', { name: 'Open photo 1' }).click()
  await expect.poll(() => turnedTo(page)).toBe('33.0,35.0')
  expect(await turns()).toEqual(['26.0,39.0', '33.0,35.0'])

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await photos.getByRole('button', { name: 'Open photo 3' }).click()
  await expect.poll(() => turnedTo(page)).toBe('26.0,39.0')
  // At least one place on the way, between the two it knew and the one it lands on.
  expect((await turns()).length).toBeGreaterThan(3)
  await expect(mini(page).locator('.globe-dot')).toHaveCount(1)

  // A memory with no location: no marker lit, and the name says so.
  const asked = page.waitForResponse((response) => response.url().includes('/rest/v1/located_photos?select=message_id'))
  await older(page).click()
  await asked
  await expect(placesButton(page)).toHaveAccessibleName('Open Places')
  await expect(mini(page).locator('.globe-dot')).toHaveCount(0)
  // It turns back to the whole world, and a step back to the located memory turns straight to its place.
  await expect.poll(() => turnedTo(page)).toBe('20.0,25.0')
  await context.close()
})

test('Places opened over the Ask popup, after the stage moved on under it, takes its place, and closing it stays on the memory now on show', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 1440, 900)
  const ask = page.getByRole('dialog', { name: 'Ask Ezeli' })
  const first = await addressOf(page)
  await strip(page).getByRole('button', { name: 'Ask Ezeli' }).click()
  await expect(ask).toBeVisible()
  await older(page).click()
  await expect.poll(() => addressOf(page)).not.toBe(first)
  const at = await addressOf(page)
  await openPlaces(page)
  await expect(ask).toHaveCount(0)
  expect(await page.evaluate(() => history.state?.layer)).toBe('places')
  expect(await addressOf(page)).toBe(at)
  await page.keyboard.press('Escape')
  await expect(placesBox(page)).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => history.state?.layer)).toBeUndefined()
  expect(await addressOf(page)).toBe(at)
  await expect(page.getByRole('region', { name: 'Conversation' })).toBeVisible()
  await context.close()
})

// The pictures for the pull request, on the made-up chats: EVIDENCE=1 pnpm exec playwright test globe -g pictures
// writes docs/evidence/places-126-*.png.
for (const [where, width, height] of sizes) {
  for (const scheme of ['dark', 'light'] as const) {
    test(`pictures: ${where} ${scheme}`, async ({ browser }) => {
      test.skip(!process.env.EVIDENCE, 'only when the pictures are made')
      if (!harboursPath) await harbours()
      const name = where === 'on a phone' ? 'phone' : 'desktop'
      const { context, page } = await windowAt(browser, width, height, addPerson(fruit('Limon')), scheme)
      await chooseFistik(page)
      await expect.poll(() => turnedTo(page)).toBe('26.0,39.0')
      await page.waitForTimeout(400)
      await page.screenshot({ path: `docs/evidence/places-126-stage-${name}-${scheme}.png` })
      await openPlaces(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      for (let step = 0; step < 3; step++) await placesBox(page).getByRole('button', { name: 'Zoom in' }).click()
      await map(page).press('ArrowLeft')
      await placesBox(page).getByRole('button', { name: '2 photos in this area' }).click()
      await expect(placesBox(page).getByRole('link', { name: /Open photo sent by/ })).toHaveCount(2)
      await page.waitForTimeout(600)
      await page.screenshot({ path: `docs/evidence/places-126-overlay-${name}-${scheme}.png` })
      await context.close()
    })
  }
}

test('hidden photos have no marker, and a memory hidden altogether leaves Places empty', async ({ page }) => {
  await page.goto(addPerson(fruit('Limon')))
  await expect(stageDate(page)).toBeVisible()
  const listing = ownerCommand(['memory', harboursPath])
  const code = listing.stdout.match(/^([0-9a-f]{8}).*Karpuz.*\[Photo\]/m)?.[1]
  expect(code, listing.stdout).toBeDefined()
  expect(ownerCommand(['hide', harboursPath, code!]).status).toBe(0)
  const loaded = allLocated(page)
  await openPlaces(page)
  await loaded
  await placesBox(page).getByRole('button', { name: '2 photos in this area' }).click()
  await expect(placesBox(page).getByRole('link', { name: /Open photo sent by/ })).toHaveCount(2)
  await expect(placesBox(page).getByRole('link', { name: 'Open photo sent by Karpuz' })).toHaveCount(0)

  const hidden = ownerCommand(['hide', harboursPath, '--yes'])
  expect(hidden.status, hidden.stderr).toBe(0)
  await page.goto('/')
  await expect(stageDate(page)).toBeVisible()
  await openPlaces(page)
  await expect(placesBox(page).getByText('No located photos yet')).toBeVisible()
  await expect(pins(page)).toHaveCount(0)
})

// What the first globe tests also covered, with the Copper Coast chat: a located photo's whole way.
test('a friend finds a photo at its marker, sees it cut to four by three, opens its memory in the same window or in another tab, and signed out sees nothing', async ({ page, request }) => {
  await importLocated('Copper Coast', [['00000009-PHOTO-2023-07-14-21-10-05.jpg', '#b97e54', '35/1 10/1 0/1', '33/1 21/1 0/1']])
  const anonymous = await request.get(`${apiUrl}/rest/v1/located_photos?select=*`, { headers: { apikey: publishableKey } })
  expect(anonymous.ok()).toBe(false)
  await page.goto('/globe')
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
  const link = addPerson(fruit('Limon'))
  await page.goto(link)
  await expect(stageDate(page)).toBeVisible()
  await openPlaces(page)
  const box = placesBox(page)
  await box.getByRole('button', { name: 'Zoom in' }).click()
  await box.getByRole('button', { name: 'Photo sent by Karpuz' }).click()
  const choice = box.getByRole('link', { name: 'Open photo sent by Karpuz' })
  await expect(choice.getByRole('img')).toBeVisible()
  // The photo sits inside its own choice, cut to four by three; it does not lie over the page.
  const [frame, picture] = [(await choice.boundingBox())!, (await choice.getByRole('img').boundingBox())!]
  expect(picture.y).toBeGreaterThanOrEqual(frame.y - 1)
  expect(picture.y + picture.height).toBeLessThanOrEqual(frame.y + frame.height + 1)
  expect(picture.width / picture.height).toBeCloseTo(4 / 3, 1)

  // A browser opening the anchor in another tab uses its address: the memory, with that photo on show.
  const address = await choice.getAttribute('href')
  const tab = await page.context().newPage()
  try {
    await tab.goto(new URL(address!, page.url()).href)
    await expect(stagePhoto(tab)).toHaveAccessibleName('Open photo 2')
    // The anchor has done its work and goes (the address the test reads follows the page a moment later).
    await expect.poll(() => new URL(tab.url()).hash).toBe('')
    await expect(tab.getByRole('dialog')).toHaveCount(0)
  } finally {
    await tab.close()
  }

  await choice.click()
  await expect(stagePhoto(page)).toHaveAccessibleName('Open photo 2')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText('Çok güzel çıkmış!')).toBeVisible()
  const path = new URL(page.url()).pathname
  await page.getByRole('button', { name: /^Menu:/ }).click()
  await page.getByRole('button', { name: 'Sign out on this device' }).click()
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Photo sent by Karpuz' })).toHaveCount(0)
  await page.goto(link)
  await expect(stageDate(page)).toBeVisible()
  const hidden = ownerCommand(['hide', path, '--yes'])
  expect(hidden.status, hidden.stderr).toBe(0)
})
