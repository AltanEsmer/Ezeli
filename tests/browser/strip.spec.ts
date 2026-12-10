// The timeline strip as a friend uses it, on the small made-up archive of import.setup.ts: four memories
// of 2023 (22 January, 5 March, 14 July, 15 July), so the strip says "1 of 4" to "4 of 4". The large
// archive is checked in large.spec.ts. Things are found by role and name; the bars are the one thing
// with no name, so a test reads their `data-count`.
import { type Page, expect, test } from '@playwright/test'
import { addPerson, apiUrl, bars, crumbs, dots, expectNoSidewaysScroll, fruit, newer, older, openStage, openWide, ownerCommand, position, publishableKey, scopeBar, stageDate, stagePhoto, strip, track, yearButton } from './support.ts'

const NEWEST = 'Saturday, July 15, 2023'
const SECOND = 'Friday, July 14, 2023'
const THIRD = 'Sunday, March 5, 2023'
const FIRST = 'Sunday, January 22, 2023'
const path = (page: Page) => page.evaluate(() => location.pathname)

// A press on the track, at a place along it from 0 (the oldest memory) to 1 (the newest).
async function along(page: Page, fraction: number) {
  const box = (await track(page).boundingBox())!
  // The very ends are just inside the track.
  return { x: box.x + 0.2 + (box.width - 0.4) * fraction, y: box.y + box.height / 2 }
}

// Every text a screen reader would be told while `act` runs.
async function told(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const heard: string[] = []
    ;(window as unknown as { heard: string[] }).heard = heard
    new MutationObserver(() => heard.push(document.querySelector('[role="status"]')!.textContent!)).observe(document.querySelector('[role="status"]')!, { childList: true, characterData: true, subtree: true })
  })
  await act()
  await page.waitForTimeout(300)
  return page.evaluate(() => (window as unknown as { heard: string[] }).heard.filter(Boolean))
}

for (const [where, open] of [
  ['on a phone', async (page: Page) => { await openStage(page) }],
  ['on a PC', async (page: Page) => { await page.setViewportSize({ width: 1440, height: 900 }); await openStage(page) }],
] as const) {
  test.describe(where, () => {
    test('shows the strip with a bar for each slice, the count, a button for the year and the marker at the newest memory', async ({ page }) => {
      await open(page)
      await expect(position(page, '4 of 4')).toBeVisible()
      await expect(bars(page)).toHaveCount(96)
      const counts = await bars(page).evaluateAll((all) => all.map((bar) => Number(bar.getAttribute('data-count'))))
      expect(counts.reduce((a, b) => a + b, 0)).toBe(4)
      expect(Math.max(...counts)).toBeGreaterThanOrEqual(1)
      await expect(yearButton(page, '2023')).toHaveAccessibleName('2023, 4 memories')
      await expect(track(page)).toHaveAttribute('aria-valuetext', NEWEST)
      await expect(track(page)).toHaveAttribute('aria-valuenow', '4')
      // The newest memory is at the right end of the track.
      const box = (await track(page).boundingBox())!
      await expect.poll(async () => (await track(page).locator('i').boundingBox())!.x).toBeGreaterThan(box.x + box.width - 4)
    })

    test('the marker, the count and the name follow the arrows, the keys and an address', async ({ page }) => {
      await open(page)
      const markerX = async () => (await track(page).locator('i').boundingBox())!.x
      const at = [await markerX()]
      await page.getByRole('button', { name: 'Older memory' }).click()
      await expect(stageDate(page)).toHaveText(SECOND)
      await expect(position(page, '3 of 4')).toBeVisible()
      await expect(track(page)).toHaveAttribute('aria-valuetext', SECOND)
      at.push(await markerX())

      await page.keyboard.press('ArrowLeft')
      await expect(stageDate(page)).toHaveText(THIRD)
      await expect(position(page, '2 of 4')).toBeVisible()
      await expect(track(page)).toHaveAttribute('aria-valuetext', THIRD)
      await expect.poll(markerX).toBeLessThan(at[1]!)

      const address = page.url()
      await page.goto('/')
      await expect(position(page, '4 of 4')).toBeVisible()
      await page.goto(address)
      await expect(position(page, '2 of 4')).toBeVisible()
      await expect(track(page)).toHaveAttribute('aria-valuetext', THIRD)
    })

    test('a press on the track opens the memory nearest that date, and Back leaves the stage', async ({ page }) => {
      await page.goto(addPerson(fruit('Karpuz')))
      await page.getByRole('link', { name: 'Import photos', exact: true }).click()
      await expect(page).toHaveURL(/\/import$/)
      await page.getByRole('link', { name: 'Ezeli' }).click()
      await expect(stageDate(page)).toHaveText(NEWEST)
      if (where === 'on a PC') await page.setViewportSize({ width: 1440, height: 900 })

      let { x, y } = await along(page, 0.55)
      await page.mouse.click(x, y)
      // Between 22 January and 15 July, at 55 %: 5 March is the nearest.
      await expect(stageDate(page)).toHaveText(THIRD)
      await expect(position(page, '2 of 4')).toBeVisible()
      ;({ x, y } = await along(page, 0))
      await page.mouse.click(x, y)
      await expect(stageDate(page)).toHaveText(FIRST)
      ;({ x, y } = await along(page, 1))
      await page.mouse.click(x, y)
      await expect(stageDate(page)).toHaveText(NEWEST)
      await expect(position(page, '4 of 4')).toBeVisible()

      await page.goBack()
      await expect(page).toHaveURL(/\/import$/)
    })

    test('a drag keeps opening the nearest memory, with at most one request at a time, in 160 ms and without the slide', async ({ page }) => {
      await page.goto(addPerson(fruit('Karpuz')))
      await page.getByRole('link', { name: 'Import photos', exact: true }).click()
      await page.getByRole('link', { name: 'Ezeli' }).click()
      await expect(stageDate(page)).toHaveText(NEWEST)
      if (where === 'on a PC') await page.setViewportSize({ width: 1440, height: 900 })
      let inFlight = 0
      let most = 0
      let asked = 0
      await page.route(/\/rpc\/timeline_place/, async (route) => {
        inFlight += 1
        asked += 1
        most = Math.max(most, inFlight)
        await new Promise((done) => setTimeout(done, 120))
        await route.continue()
        inFlight -= 1
      })
      await page.evaluate(() => {
        const seen: { name: string; duration: number }[] = []
        ;(window as unknown as { seen: typeof seen }).seen = seen
        document.addEventListener('animationstart', (event) => seen.push({ name: (event as AnimationEvent).animationName, duration: parseFloat(getComputedStyle(event.target as Element).animationDuration) * 1000 }), true)
      })

      const start = await along(page, 1)
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      // A fast drag: more moves than the server can answer.
      for (let step = 0; step <= 30; step += 1) {
        const point = await along(page, 1 - step / 60)
        await page.mouse.move(point.x, point.y)
      }
      await page.mouse.up()
      await expect(stageDate(page)).toHaveText(THIRD)
      await expect(position(page, '2 of 4')).toBeVisible()
      expect(most).toBe(1)
      expect(asked).toBeLessThan(31)

      const seen = await page.evaluate(() => (window as unknown as { seen: { name: string; duration: number }[] }).seen)
      expect(seen.some((each) => each.name === 'quick-in' && each.duration === 160)).toBe(true)
      // The first press slides in; the moves after it do not.
      expect(seen.filter((each) => each.name === 'slide-in').length).toBeLessThanOrEqual(1)
      await page.goBack()
      await expect(page).toHaveURL(/\/import$/)
    })

    test('the track and the year buttons are reached with Tab; Home, End, the arrows and the page keys work; one key steps one memory', async ({ page }) => {
      await open(page)
      for (let tabs = 0; tabs < 80 && !(await track(page).evaluate((el) => el === document.activeElement)); tabs += 1) await page.keyboard.press('Tab')
      await expect(track(page)).toBeFocused()
      // The four memories have a dot each (the stretch holds 80 or fewer); the year button follows them.
      for (let n = 0; n < 4; n += 1) {
        await page.keyboard.press('Tab')
        await expect(dots(page).nth(n)).toBeFocused()
      }
      await page.keyboard.press('Tab')
      await expect(yearButton(page, '2023')).toBeFocused()
      for (let n = 0; n < 5; n += 1) await page.keyboard.press('Shift+Tab')
      await expect(track(page)).toBeFocused()

      await page.keyboard.press('ArrowLeft')
      await expect(stageDate(page)).toHaveText(SECOND)
      // Exactly one memory for one press: the track's key and the window's key do not both act.
      await page.waitForTimeout(300)
      await expect(stageDate(page)).toHaveText(SECOND)
      await expect(position(page, '3 of 4')).toBeVisible()
      // Down and up are older and newer too, as a slider's keys are.
      await page.keyboard.press('ArrowDown')
      await expect(stageDate(page)).toHaveText(THIRD)
      await page.keyboard.press('ArrowUp')
      await expect(stageDate(page)).toHaveText(SECOND)
      await page.keyboard.press('Home')
      await expect(stageDate(page)).toHaveText(FIRST)
      await page.keyboard.press('End')
      await expect(stageDate(page)).toHaveText(NEWEST)
      await page.keyboard.press('ArrowLeft')
      await expect(stageDate(page)).toHaveText(SECOND)
      // A year back from 14 July 2023 is nearest to 22 January 2023; a year forward is past the newest.
      await page.keyboard.press('PageUp')
      await expect(stageDate(page)).toHaveText(FIRST)
      await page.keyboard.press('PageDown')
      await expect(stageDate(page)).toHaveText(NEWEST)
      await page.keyboard.press('Shift+ArrowLeft')
      await expect(stageDate(page)).toHaveText(NEWEST)

      // A year that holds the memory on show: it stays, and the strip looks closer at the year.
      await yearButton(page, '2023').click()
      await expect(stageDate(page)).toHaveText(NEWEST)
      await expect(crumbs(page)).toBeVisible()
    })
  })
}

test.describe('on a PC', () => {
  test('is 212 px high under the columns, 196 px in a window under 780 px high, and shows the line in the header', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toHaveText(NEWEST)
    await expect(page.getByRole('banner').getByText('4 memories since January 2023')).toBeVisible()
    await expect(track(page)).toBeVisible()
    expect((await strip(page).boundingBox())!.height).toBe(212)
    const row = (await page.getByRole('textbox', { name: 'Add your note' }).boundingBox())!
    expect(row.y + row.height).toBeLessThanOrEqual(900 - 212)
    // The arrows stay beside the photo, 48 px, above the strip.
    const arrow = (await older(page).boundingBox())!
    expect([arrow.width, arrow.height]).toEqual([48, 48])
    expect(arrow.y + arrow.height).toBeLessThanOrEqual(900 - 212)

    await page.setViewportSize({ width: 1440, height: 760 })
    expect((await strip(page).boundingBox())!.height).toBe(196)
    await context.close()
  })

  test('the header line is in Turkish, with the numbers and the month of that language', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { locale: 'tr-TR' })
    await expect(page.getByRole('banner').getByText('4 anı, Ocak 2023 tarihinden beri')).toBeVisible()
    await expect(position(page, '4 / 4')).toBeVisible()
    await expect(page.getByRole('slider', { name: 'Zaman çizgisi' })).toBeVisible()
    await expect(page.getByRole('button', { name: '2023, 4 anı' })).toBeVisible()
    await context.close()
  })

  test('a screen reader is told the new date after a step, not on the first load, and focus is not lost', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toHaveText(NEWEST)
    await expect(page.getByRole('status')).toHaveText('')

    // A key pressed with nothing focused steps and leaves the focus alone: no outline appears.
    await page.keyboard.press('ArrowLeft')
    await expect(stageDate(page)).toHaveText(SECOND)
    await expect(page.getByRole('status')).toHaveText(`Now showing ${SECOND}, 3 of 4`)
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    await page.keyboard.press('ArrowRight')
    await expect(stageDate(page)).toHaveText(NEWEST)

    // The focus is in the memory (the photo), which a step replaces: it goes to the track.
    await stagePhoto(page).focus()
    await page.keyboard.press('ArrowLeft')
    await expect(stageDate(page)).toHaveText(SECOND)
    await expect(page.getByRole('status')).toHaveText(`Now showing ${SECOND}, 3 of 4`)
    await expect(track(page)).toBeFocused()

    // The focus is on the arrow that becomes disabled at the first memory: it goes to the track too.
    await page.keyboard.press('Home')
    await expect(stageDate(page)).toHaveText(FIRST)
    await page.keyboard.press('End')
    await expect(stageDate(page)).toHaveText(NEWEST)
    await page.keyboard.press('Home')
    await expect(stageDate(page)).toHaveText(FIRST)
    await newer(page).click()
    await expect(stageDate(page)).toHaveText(THIRD)
    await older(page).click()
    await expect(stageDate(page)).toHaveText(FIRST)
    await expect(older(page)).toBeDisabled()
    await expect(track(page)).toBeFocused()

    // A drag across memories tells the last one only.
    const heard = await told(page, async () => {
      const start = await along(page, 0)
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      for (let step = 0; step <= 40; step += 1) {
        const point = await along(page, step / 40)
        await page.mouse.move(point.x, point.y)
      }
      await page.mouse.up()
      await expect(stageDate(page)).toHaveText(NEWEST)
    })
    expect(heard).toEqual([`Now showing ${NEWEST}, 4 of 4`])

    // Two keys with nothing between them: the last one wins, also when it leads back to where the first began
    // (the stage is there already, so the check waits for both keys to have had their effect).
    await track(page).evaluate((element) => { for (const key of ['Home', 'End']) element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
    await page.waitForTimeout(600)
    await expect(stageDate(page)).toHaveText(NEWEST)
    await context.close()
  })
})

test('a memory opened again after leaving the stage does not slide in', async ({ browser }) => {
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
  await expect(stageDate(page)).toHaveText(NEWEST)
  await older(page).click()
  await expect(stageDate(page)).toHaveText(SECOND)
  await page.getByRole('link', { name: 'Import photos', exact: true }).click()
  await expect(page).toHaveURL(/\/import$/)
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { seen: string[] }).seen = seen
    document.addEventListener('animationstart', (event) => seen.push((event as AnimationEvent).animationName), true)
  })
  await page.goBack()
  await expect(stageDate(page)).toHaveText(SECOND)
  await page.waitForTimeout(300)
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen)
  expect(seen.filter((name) => name === 'slide-in' || name === 'side-in')).toEqual([])
  await context.close()
})

test.describe('on a phone', () => {
  test('when the counts cannot be read, older and newer still work, and the bars come with the next memory', async ({ page }) => {
    let failing = true
    await page.route(/\/rpc\/timeline_strip/, (route) => (failing ? route.abort() : route.continue()))
    await openStage(page)
    await expect(older(page)).toBeVisible()
    await expect(newer(page)).toBeDisabled()
    await expect(track(page)).toHaveCount(0)
    failing = false
    await older(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    await expect(track(page)).toBeVisible()
    await expect(position(page, '3 of 4')).toBeVisible()
  })

  test('a place that cannot be read shows no count and no marker, rather than the last memory\'s', async ({ page }) => {
    await openStage(page)
    await expect(position(page, '4 of 4')).toBeVisible()
    await page.route(/\/rpc\/timeline_place/, (route) => route.abort())
    await older(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    await expect(strip(page).getByText(/ of 4$/)).toHaveCount(0)
    await expect(track(page)).not.toHaveAttribute('aria-valuenow')
  })

  test('a finger that scrolls the page over the strip opens nothing; a tap and a sideways drag open the nearest memory', async ({ page }) => {
    await openStage(page)
    await expect(position(page, '4 of 4')).toBeVisible()
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    const box = (await track(page).boundingBox())!
    const y = box.y + box.height / 2
    const left = box.x + 4

    // Up the screen from the old end of the track: the page scrolls and the memory stays.
    await touch('touchStart', [{ x: left, y }])
    for (let moved = 1; moved <= 12; moved += 1) await touch('touchMove', [{ x: left, y: y - moved * 12 }])
    await touch('touchEnd', [])
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
    await page.waitForTimeout(300)
    await expect(stageDate(page)).toHaveText(NEWEST)

    // A tap there opens the oldest memory.
    await page.touchscreen.tap(left, y)
    await expect(stageDate(page)).toHaveText(FIRST)

    // A drag along the track to its new end opens the newest.
    await touch('touchStart', [{ x: left, y }])
    for (let moved = 1; moved <= 20; moved += 1) await touch('touchMove', [{ x: left + ((box.width - 4.5) * moved) / 20, y }])
    await touch('touchEnd', [])
    await expect(stageDate(page)).toHaveText(NEWEST)
  })

  test('is fixed at the bottom with older, the count and newer in its top row, no arrows beside the photo, and no line in the header', async ({ page }) => {
    await openStage(page)
    await expect(page.getByRole('banner').getByText(/memories since/)).toHaveCount(0)
    const box = (await strip(page).boundingBox())!
    expect(box.y + box.height).toBe(844)
    const [back, forward, count] = [(await older(page).boundingBox())!, (await newer(page).boundingBox())!, (await position(page, '4 of 4').boundingBox())!]
    // The row of scope buttons is the first row of the strip; the top row of steps comes right under it.
    const whose = (await scopeBar(page).boundingBox())!
    expect(whose.y).toBeGreaterThanOrEqual(box.y)
    for (const part of [back, forward, count]) {
      expect(part.y).toBeGreaterThanOrEqual(whose.y + whose.height - 1)
      expect(part.y + part.height).toBeLessThan(whose.y + whose.height + 60)
    }
    expect(back.x + back.width).toBeLessThanOrEqual(count.x)
    expect(count.x + count.width).toBeLessThanOrEqual(forward.x)

    // The page scrolls above it, and its last content (the comment field) can be seen above the strip.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    const field = (await page.getByRole('textbox', { name: 'Add your note' }).boundingBox())!
    expect(field.y + field.height).toBeLessThanOrEqual(box.y)
    expect((await strip(page).boundingBox())!.y).toBe(box.y)
    await expectNoSidewaysScroll(page)
  })
})

for (const width of [390, 900, 1440, 1920]) {
  test(`does not scroll sideways at ${width} px, with the strip and after a step`, async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width })
    await expect(position(page, '4 of 4')).toBeVisible()
    await expectNoSidewaysScroll(page)
    await track(page).focus()
    await page.keyboard.press('ArrowLeft')
    await expect(position(page, '3 of 4')).toBeVisible()
    await expectNoSidewaysScroll(page)
    await context.close()
  })
}

test('with the device set to less motion nothing on the strip grows, slides or turns', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
  await context.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { seen: string[] }).seen = seen
    for (const name of ['animationstart', 'transitionrun']) document.addEventListener(name, (event) => seen.push(`${name} ${(event.target as Element).tagName}`), true)
  })
  const page = await context.newPage()
  await page.goto(addPerson(fruit('Karpuz')))
  await expect(position(page, '4 of 4')).toBeVisible()
  await track(page).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(position(page, '3 of 4')).toBeVisible()
  await page.waitForTimeout(400)
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([])
  await context.close()
})

test('the strip is the same in both themes, and its text is clear', async ({ browser }) => {
  for (const colorScheme of ['dark', 'light'] as const) {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { colorScheme })
    await expect(position(page, '4 of 4')).toBeVisible()
    // The count and the years are --mut on the page colour: 4.5 to 1 or more (checked from the tokens).
    const colours = [
      await position(page, '4 of 4').evaluate((element) => getComputedStyle(element).color),
      await yearButton(page, '2023').evaluate((element) => getComputedStyle(element).color),
      await strip(page).evaluate((element) => getComputedStyle(element).backgroundColor),
    ]
    const rgb = (text: string) => text.match(/\d+/g)!.slice(0, 3).map(Number)
    const light = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!)
    const lin = (v: number) => ((v / 255) <= 0.03928 ? v / 255 / 12.92 : (((v / 255) + 0.055) / 1.055) ** 2.4)
    const ratio = (a: number[], b: number[]) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)
    for (const text of colours.slice(0, 2)) expect(ratio(rgb(text!), rgb(colours[2]!))).toBeGreaterThanOrEqual(4.5)
    await context.close()
  }
})

test('the new database functions give nothing to a visitor, and nothing once the session has ended', async ({ browser, request }) => {
  const name = fruit('Karpuz')
  const { context, page } = await openWide(browser, addPerson(name))
  await expect(position(page, '4 of 4')).toBeVisible()
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((each) => each.endsWith('-auth-token'))!
    return JSON.parse(localStorage.getItem(key)!).access_token as string
  })
  const call = (headers: Record<string, string>, fn: string, data: object = {}) => request.post(`${apiUrl}/rest/v1/rpc/${fn}`, { headers: { ...headers, 'content-type': 'application/json' }, data })
  const friend = { apikey: publishableKey, authorization: `Bearer ${token}` }
  expect(((await (await call(friend, 'timeline_strip')).json()) as { total: number }).total).toBe(4)
  expect(await (await call(friend, 'timeline_place', { p_at: '2023-03-06T00:00:00' })).json()).toMatchObject({ position: 2 })

  for (const [fn, data] of [['timeline_strip', {}], ['timeline_place', { p_at: '2023-03-06T00:00:00' }]] as const) {
    expect((await call({ apikey: publishableKey }, fn, data)).ok(), fn).toBe(false)
  }
  expect(ownerCommand(['person', 'relink', '--name', name]).status).toBe(0)
  expect(await (await call(friend, 'timeline_strip')).json()).toEqual({ total: 0 })
  expect(await (await call(friend, 'timeline_place', { p_at: '2023-03-06T00:00:00' })).json()).toBeNull()
  await context.close()
})

// Play, on the same four memories: it goes to the next newer one 4 seconds after the last is on show.
// The clock is Playwright's, so no test waits for real.
const playButton = (page: Page) => page.getByRole('button', { name: /^(Play|Oynat)$/ })
// Lets 4 seconds pass until the stage shows `date`. The next step is only asked for once the memory
// is on show, so a press that comes too early does nothing and is made again.
async function until(page: Page, date: string) {
  for (let i = 0; i < 20; i += 1) {
    await page.clock.fastForward(4000)
    if (await expect(stageDate(page)).toHaveText(date, { timeout: 1500 }).then(() => true, () => false)) return
  }
  await expect(stageDate(page)).toHaveText(date)
}
// Ten more seconds pass and the memory has not changed.
async function stays(page: Page, text: string) {
  await page.clock.fastForward(10_000)
  await expect(position(page, text)).toBeVisible()
  await expect(playButton(page)).toHaveAttribute('aria-pressed', 'false')
}

for (const [where, size] of [['on a phone', { width: 390, height: 844 }], ['on a PC', { width: 1440, height: 900 }]] as const) {
  test.describe(`play ${where}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(size)
      await openStage(page)
      await expect(position(page, '4 of 4')).toBeVisible()
      await page.clock.install()
    })

    test('at the newest it starts from the oldest, steps every 4 seconds, and stops at the newest', async ({ page }) => {
      await expect(playButton(page)).toHaveAccessibleName('Play')
      await expect(playButton(page)).toHaveAttribute('aria-pressed', 'false')
      await expectNoSidewaysScroll(page)
      await playButton(page).click()
      await expect(position(page, '1 of 4')).toBeVisible()
      await expect(stageDate(page)).toHaveText(FIRST)
      await expect(playButton(page)).toHaveAttribute('aria-pressed', 'true')
      await page.clock.fastForward(3000)
      await expect(position(page, '1 of 4')).toBeVisible()
      await until(page, THIRD)
      await until(page, SECOND)
      await until(page, NEWEST)
      await expect(playButton(page)).toHaveAttribute('aria-pressed', 'false')
    })

    test('pressed on another memory it goes forward from there, and Back leaves the stage after the steps', async ({ page }) => {
      await page.goto('/import')
      await page.getByRole('link', { name: 'Ezeli' }).click()
      await older(page).click()
      await expect(position(page, '3 of 4')).toBeVisible()
      await older(page).click()
      await expect(position(page, '2 of 4')).toBeVisible()
      await playButton(page).click()
      await until(page, SECOND)
      await until(page, NEWEST)
      await page.goBack()
      await expect(page).toHaveURL(/\/import$/)
      expect(await path(page)).toBe('/import')
    })

    test('a press on Older, a key, the track, the photo or the button itself stops it', async ({ page }) => {
      const stopsWith = async (text: string, act: () => Promise<void>) => {
        await playButton(page).click()
        await expect(playButton(page)).toHaveAttribute('aria-pressed', 'true')
        await act()
        await expect(playButton(page)).toHaveAttribute('aria-pressed', 'false')
        await stays(page, text)
      }
      await older(page).click()
      await expect(position(page, '3 of 4')).toBeVisible()
      await stopsWith('2 of 4', () => older(page).click())
      await stopsWith('2 of 4', () => playButton(page).click())
      await stopsWith('2 of 4', () => page.keyboard.press('Shift'))
      // A turn of the wheel (reading the conversation), and the tab put away.
      await stopsWith('2 of 4', () => page.mouse.wheel(0, 40))
      await stopsWith('2 of 4', () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) }))
      // The button by the keyboard: Enter starts it and Space stops it; another key on it stops it too.
      await playButton(page).focus()
      await page.keyboard.press('Enter')
      await expect(playButton(page)).toHaveAttribute('aria-pressed', 'true')
      await page.keyboard.press('Space')
      await expect(playButton(page)).toHaveAttribute('aria-pressed', 'false')
      await stays(page, '2 of 4')
      await page.keyboard.press('Enter')
      await expect(playButton(page)).toHaveAttribute('aria-pressed', 'true')
      await page.keyboard.press('ArrowLeft')
      await expect(playButton(page)).toHaveAttribute('aria-pressed', 'false')
      await stays(page, '1 of 4')
      await newer(page).click()
      await expect(position(page, '2 of 4')).toBeVisible()
      await stopsWith('1 of 4', async () => { const box = (await track(page).boundingBox())!; await page.mouse.click(box.x + 2, box.y + box.height / 2) })
      await stopsWith('1 of 4', () => stagePhoto(page).click())
      await expect(page.getByRole('dialog', { name: 'Photo' })).toBeVisible()
    })

  })
}

test('on a very narrow phone the row keeps its arrows, play and the count apart, with the names for a screen reader', async ({ browser }) => {
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width: 320 })
  await expect(position(page, '4 of 4')).toBeVisible()
  await expect(older(page)).toHaveAccessibleName('Older memory')
  const boxes = await Promise.all([older(page), playButton(page), position(page, '4 of 4'), newer(page)].map(async (each) => (await each.boundingBox())!))
  for (const [i, box] of boxes.entries()) {
    if (i) expect(box.x).toBeGreaterThanOrEqual(boxes[i - 1]!.x + boxes[i - 1]!.width)
    if (i !== 2) expect(box.width).toBeGreaterThanOrEqual(44)
    if (i !== 2) expect(box.width).toBeLessThanOrEqual(48)
  }
  // Room for a count of a real archive ("12,480 of 12,480") on one line.
  expect(boxes[2]!.width).toBeGreaterThanOrEqual(120)
  await expectNoSidewaysScroll(page)
  await context.close()
})

test('the button is named in Turkish, and nothing runs off the side at 390 px', async ({ browser }) => {
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width: 390, locale: 'tr-TR' })
  await expect(position(page, '4 / 4')).toBeVisible()
  await expect(playButton(page)).toHaveAccessibleName('Oynat')
  await expect(playButton(page)).toHaveAttribute('aria-pressed', 'false')
  await expectNoSidewaysScroll(page)
  await context.close()
})

test('with the device set to less motion play still steps, and nothing slides', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
  await context.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { seen: string[] }).seen = seen
    for (const name of ['animationstart', 'transitionrun']) document.addEventListener(name, (event) => seen.push(`${name} ${(event.target as Element).tagName}`), true)
  })
  const page = await context.newPage()
  await page.goto(addPerson(fruit('Karpuz')))
  await expect(position(page, '4 of 4')).toBeVisible()
  await page.clock.install()
  await playButton(page).click()
  await expect(position(page, '1 of 4')).toBeVisible()
  await until(page, THIRD)
  await until(page, SECOND)
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([])
  await context.close()
})
