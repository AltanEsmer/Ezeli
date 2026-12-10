// The person scope, on the memories the earlier projects imported (the people file ids: karpuz, limon,
// fistik, cilek, incir) and what people.setup.ts adds: Limon is in eleven memories and sent six photos
// (under two names), Çilek is in one (3 August 2019) and sent none, and five more people (Armut, Elma,
// Erik, Kiraz, Muz) wrote in two memories of March 2018, older than everything else, so the group is
// ten people. People made with `person add` have no lasting id and have no button. The tests look for
// these people and do not count everyone, so a later fixture with another person changes nothing; the
// size of the archive is read from the stage itself.
import { type Page, expect, test } from '@playwright/test'
import { addPerson, apiUrl, bars, crumbs, dots, expectNoSidewaysScroll, fruit, leaveStage, newer, older, openStage, openWide, ownerCommand, position, publishableKey, scopeBar, scopeButton, scopeOf, settled, stageDate, stepTo, strip, track, yearButton } from './support.ts'

const LIMON = [
  'Saturday, January 20, 2024', 'Thursday, January 18, 2024', 'Sunday, January 14, 2024', 'Saturday, September 2, 2023', 'Friday, July 14, 2023', 'Sunday, March 5, 2023',
  'Sunday, January 22, 2023', 'Tuesday, January 10, 2023', 'Thursday, December 1, 2022', 'Thursday, November 10, 2022', 'Saturday, August 3, 2019',
]
const CILEK = 'Saturday, August 3, 2019'
const OLDEST = 'Saturday, March 10, 2018'
const FEBRUARY = 'Wednesday, February 1, 2023'
const NAMES = ['Armut', 'Çilek', 'Elma', 'Erik', 'Fıstık', 'İncir', 'Karpuz', 'Kiraz', 'Limon', 'Muz']
type Box = { x: number; y: number; width: number; height: number }
const levelOf = (page: Page) => page.evaluate(() => new URLSearchParams(location.search).get('in'))
const path = (page: Page) => page.evaluate(() => location.pathname)
const pressed = (page: Page, name: string | RegExp) => expect(scopeButton(page, name)).toHaveAttribute('aria-pressed', 'true')
const pressedNot = (page: Page, name: string | RegExp) => expect(scopeButton(page, name)).toHaveAttribute('aria-pressed', 'false')

// The size of the whole archive as the stage counts it at its newest memory ("212 of 212").
async function archiveSize(page: Page): Promise<number> {
  const text = (await strip(page).getByText(/^[\d,]+ of [\d,]+$/).textContent())!
  return Number(text.split(' of ')[1]!.replace(/,/g, ''))
}
const spaced = (n: number) => new Intl.NumberFormat('en-US').format(n)
// Presses a name's button and waits until it is the chosen one.
async function choose(page: Page, name: string) {
  await scopeButton(page, name).click()
  await pressed(page, name)
}

test.describe('the scope buttons', () => {
  test('are Everyone and one button for each person, by name, with the chosen one pressed', async ({ page }) => {
    await openStage(page)

    await expect(scopeButton(page, 'Muz')).toBeVisible()
    const shown = (await scopeBar(page).getByRole('button').allTextContents()).filter((name) => name === 'Everyone' || NAMES.includes(name))
    expect(shown).toEqual(['Everyone', ...NAMES])
    await pressed(page, 'Everyone')
    await pressedNot(page, 'Limon')
    // A name is marked as Turkish, the word is not.
    await expect(scopeButton(page, 'Limon')).toHaveAttribute('lang', 'tr')
    await expect(scopeButton(page, 'Everyone')).not.toHaveAttribute('lang', 'tr')

    await choose(page, 'Limon')
    await expect.poll(() => scopeOf(page)).toBe('limon')
    await pressedNot(page, 'Everyone')
    await pressedNot(page, 'Çilek')

    // One press brings everyone back.
    await scopeButton(page, 'Everyone').click()
    await pressed(page, 'Everyone')
    await expect.poll(() => scopeOf(page)).toBeNull()
    await pressedNot(page, 'Limon')
  })

  test('are large enough to press on a phone, and clear of the arrows, play and the count', async ({ page }) => {
    await openStage(page)
    await expect(position(page, /^[\d,]+ of [\d,]+$/)).toBeVisible()
    for (const name of ['Everyone', 'Limon']) expect((await scopeButton(page, name).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    const row = (await scopeBar(page).boundingBox())!
    for (const other of [older(page), newer(page), page.getByRole('button', { name: 'Play' })]) {
      const box = (await other.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      // The row of scope buttons is above them, not over them.
      expect(box.y).toBeGreaterThanOrEqual(row.y + row.height - 1)
    }
  })

  test('with ten people are one row that scrolls sideways on a phone, and the page does not', async ({ browser }) => {
    for (const width of [320, 390]) {
      const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width })
      await expect(stageDate(page)).toBeVisible()
      await expect(scopeButton(page, 'Muz')).toBeAttached()
      expect(await scopeBar(page).evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true)
      await expectNoSidewaysScroll(page)
      // The row is one row: every button is on the same line.
      const tops = await scopeBar(page).getByRole('button').evaluateAll((all) => all.map((button) => Math.round(button.getBoundingClientRect().top)))
      expect(new Set(tops).size).toBe(1)
      // The last person, chosen, is scrolled into view; the page still does not scroll sideways.
      await page.goto('/?of=muz')
      await expect(stageDate(page)).toBeVisible()
      await pressed(page, 'Muz')
      await expect(scopeButton(page, 'Muz')).toBeInViewport({ ratio: 0.95 })
      await expectNoSidewaysScroll(page)
      await context.close()
    }
  })

  test('on a PC are in the top row of the strip before the way back, give way to a narrow window and scroll with the wheel, and nothing scrolls sideways', async ({ browser }) => {
    for (const width of [900, 1440, 1920]) {
      const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width })
      await expect(stageDate(page)).toBeVisible()
      await choose(page, 'Limon')
      await yearButton(page, '2023').click()
      await expect(crumbs(page)).toBeVisible()
      await expect(position(page, /^\d+ of \d+$/)).toBeVisible()
      const [whose, way, play, count] = (await Promise.all([scopeBar(page), crumbs(page), page.getByRole('button', { name: 'Play' }), position(page, /^\d+ of \d+$/)].map(async (each) => (await each.boundingBox())!))) as [Box, Box, Box, Box]
      // One top row: the same line, in this order, none over another.
      for (const box of [way, play, count]) expect(Math.abs(box.y + box.height / 2 - (whose.y + whose.height / 2))).toBeLessThan(30)
      expect(whose.x + whose.width).toBeLessThanOrEqual(way.x + 1)
      expect(way.x + way.width).toBeLessThanOrEqual(play.x + 1)
      expect(play.x + play.width).toBeLessThanOrEqual(count.x + 1)
      // The row gives way to the window: the names scroll, and the count is never pushed out of sight.
      expect(count.x + count.width).toBeLessThanOrEqual(width - 63)
      if (width === 900) {
        expect(await scopeBar(page).evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true)
        await scopeBar(page).hover()
        await page.mouse.wheel(0, 400)
        await expect.poll(() => scopeBar(page).evaluate((row) => row.scrollLeft)).toBeGreaterThan(0)
      }
      await expectNoSidewaysScroll(page)
      await context.close()
    }
  })

  test('say their labels in Turkish, and keep the names as they are', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width: 390, locale: 'tr-TR' })
    await expect(stageDate(page)).toBeVisible()
    await expect(page.getByRole('group', { name: 'Kimin anıları' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Herkes', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Çilek', exact: true })).toBeVisible()
    await context.close()
  })
})

test.describe('a person is chosen', () => {
  test('and the arrows, the keys and the count stay among their memories, from the newest back to the oldest', async ({ page }) => {
    await openStage(page)
    await choose(page, 'Limon')
    await expect(position(page, '11 of 11')).toBeVisible()
    await expect(stageDate(page)).toHaveText(LIMON[0]!)
    await expect(newer(page)).toBeDisabled()

    for (const [i, date] of LIMON.entries()) {
      if (i) await older(page).click()
      await expect(stageDate(page)).toHaveText(date)
      await expect(position(page, `${11 - i} of 11`)).toBeVisible()
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    }
    // The oldest of the scope is the end: Older stops, though the archive holds older ones (March 2018).
    await expect(older(page)).toBeDisabled()
    await expect(newer(page)).toBeEnabled()
    await newer(page).click()
    await expect(stageDate(page)).toHaveText(LIMON[9]!)
  })

  test('and the keys, Home, End, the page keys and a press on the track go among their memories', async ({ page }) => {
    await openStage(page)
    await choose(page, 'Limon')
    await expect(position(page, '11 of 11')).toBeVisible()

    await expect(older(page)).toBeEnabled()
    // The arrow keys of the page (focus is on a button, not on the track).
    await page.keyboard.press('ArrowLeft')
    await expect(stageDate(page)).toHaveText(LIMON[1]!)
    await page.keyboard.press('ArrowRight')
    await expect(stageDate(page)).toHaveText(LIMON[0]!)

    await track(page).focus()
    await page.keyboard.press('Home')
    await expect(stageDate(page)).toHaveText(LIMON[10]!)
    await expect(position(page, '1 of 11')).toBeVisible()
    await page.keyboard.press('End')
    await expect(stageDate(page)).toHaveText(LIMON[0]!)
    await expect(position(page, '11 of 11')).toBeVisible()
    // A year back from 20 January 2024 is the memory of the scope nearest 20 January 2023: the 22nd.
    await page.keyboard.press('PageUp')
    await expect(stageDate(page)).toHaveText(LIMON[6]!)
    await expect(position(page, '5 of 11')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(stageDate(page)).toHaveText(LIMON[5]!)

    // A press at the far left of the track is the oldest memory of the scope, not of the archive.
    // (Measured once the step's slide is over, and a little inside the edge.)
    await settled(page)
    const box = (await track(page).boundingBox())!
    await page.mouse.click(box.x + 3, box.y + box.height / 2)
    await expect(stageDate(page)).toHaveText(LIMON[10]!)
    await expect(position(page, '1 of 11')).toBeVisible()
  })

  test('and the bars, the labels and the dots count only their memories, and nothing of another scope shows while they load', async ({ page }) => {
    await openStage(page)
    const all = await archiveSize(page)
    const sum = () => bars(page).evaluateAll((each) => each.reduce((total, bar) => total + Number(bar.getAttribute('data-count')), 0))
    await expect.poll(sum).toBe(all)
    await expect(yearButton(page, '2018')).toHaveAccessibleName(/^2018, \d+ memories$/)

    // The counts of this scope take a moment: the old ones are not drawn meanwhile, nor the old position.
    await page.route(/\/rpc\/timeline_strip/, async (route) => {
      if ((route.request().postDataJSON() as { p_person?: string }).p_person === 'limon') await new Promise((done) => setTimeout(done, 800))
      await route.continue()
    })
    await scopeButton(page, 'Limon').click()
    await expect(bars(page)).toHaveCount(0)
    await expect(strip(page).getByText(/ of /)).toHaveCount(0)
    await expect(bars(page)).toHaveCount(96)
    await expect.poll(sum).toBe(11)
    await page.unroute(/\/rpc\/timeline_strip/)
    await expect(position(page, '11 of 11')).toBeVisible()
    await expect(yearButton(page, '2023')).toHaveAccessibleName('2023, 5 memories')
    await expect(yearButton(page, '2022')).toHaveAccessibleName('2022, 2 memories')
    await expect(yearButton(page, '2024')).toHaveAccessibleName('2024, 3 memories')
    await expect(yearButton(page, '2019')).toHaveAccessibleName('2019, 1 memory')
    // The years of the archive that this person is not in are not there.
    await expect(yearButton(page, '2018')).toHaveCount(0)

    // A year: a dot for each of their memories in it, and a month's count under its name.
    await yearButton(page, '2023').click()
    await expect.poll(() => levelOf(page)).toBe('2023')
    await expect(page.getByRole('button', { name: /^\w+ 2023, \d+ memor(y|ies)$/ }).filter({ hasText: /./ })).toHaveCount(12)
    await expect(page.getByRole('button', { name: 'March 2023, 1 memory' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'February 2023, 0 memories' })).toBeDisabled()
    await page.getByRole('button', { name: 'January 2023, 2 memories' }).click()
    await expect.poll(() => levelOf(page)).toBe('2023-01')
    await expect(dots(page)).toHaveCount(2)
    await scopeButton(page, 'Everyone').click()
    await expect.poll(() => scopeOf(page)).toBeNull()
    await expect.poll(() => levelOf(page)).toBe('2023-01')
    await expect(position(page, new RegExp(`^[\\d,]+ of ${spaced(all)}$`))).toBeVisible()
  })

  test('and the memory on show, when the person is not in it, gives way to the nearest older one they are in', async ({ page }) => {
    await openStage(page)
    await track(page).focus()
    // 1 February 2023 is not Limon's: it is the next one after their 22 January.
    for (let i = 0; i < 40 && (await stageDate(page).textContent()) !== FEBRUARY; i += 1) {
      await older(page).click()
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    }
    await expect(stageDate(page)).toHaveText(FEBRUARY)
    await scopeButton(page, 'Limon').click()
    await expect(stageDate(page)).toHaveText(LIMON[6]!)
    await expect(position(page, '5 of 11')).toBeVisible()
    await expect.poll(() => scopeOf(page)).toBe('limon')
    expect(await path(page)).toMatch(/^\/m\//)
  })

  test('and when nothing older holds them, the oldest memory of the scope opens', async ({ page }) => {
    await openStage(page)
    await track(page).focus()
    await page.keyboard.press('Home')
    await expect(stageDate(page)).toHaveText(OLDEST)

    await scopeButton(page, 'Çilek').click()

    await expect(stageDate(page)).toHaveText(CILEK)
    await expect(position(page, '1 of 1')).toBeVisible()
    await expect(older(page)).toBeDisabled()
    await expect(newer(page)).toBeDisabled()
  })

  test('also when it is the address that says so: a memory with another person\'s scope is replaced by the nearest of the scope', async ({ page }) => {
    await openStage(page)
    await track(page).focus()
    await page.keyboard.press('Home')
    await expect(stageDate(page)).toHaveText(OLDEST)
    const address = new URL(page.url()).pathname

    await page.goto(`${address}?of=limon`)

    // Nothing of Limon's is older than March 2018: the oldest of the scope.
    await expect(stageDate(page)).toHaveText(LIMON[10]!)
    await expect(position(page, '1 of 11')).toBeVisible()
  })

  test('and of two names pressed one after the other, the last one is the scope', async ({ page }) => {
    await openStage(page)
    // Both answers are still on their way when the second name is pressed.
    await page.route(/\/rpc\/timeline_place/, async (route) => {
      await new Promise((done) => setTimeout(done, 400))
      await route.continue()
    })
    await scopeButton(page, 'Limon').click()
    await scopeButton(page, 'Karpuz').click()

    await pressed(page, 'Karpuz')
    await pressedNot(page, 'Limon')
    await expect.poll(() => scopeOf(page)).toBe('karpuz')
  })

  test('and Other years offers only the years they have that month in, and goes to their memory of it', async ({ page }) => {
    await openStage(page)
    await choose(page, 'Limon')
    await expect(stageDate(page)).toHaveText(LIMON[0]!)
    // The arrow is back once the memory is on show in the new scope: the menu is then the scope's.
    await expect(older(page)).toBeEnabled()
    const menu = page.getByText('Other years', { exact: true })
    await menu.click()
    await expect(page.getByRole('link', { name: /^\d{4}$/ })).toHaveText(['2023'])

    await page.getByRole('link', { name: '2023', exact: true }).click()

    await expect(stageDate(page)).toHaveText(LIMON[7]!)
    await expect.poll(() => scopeOf(page)).toBe('limon')
    await expect.poll(() => levelOf(page)).toBe('2023-01')
    await pressed(page, 'Limon')
    // March 2018 is other people's: at Limon's March there is nothing to offer, and with everyone there is.
    await crumbs(page).getByRole('button', { name: 'All years' }).click()
    await track(page).focus()
    await page.keyboard.press('End')
    await expect(stageDate(page)).toHaveText(LIMON[0]!)
    await stepTo(page, LIMON[5]!)
    await expect(position(page, '6 of 11')).toBeVisible()
    await expect(menu).toHaveCount(0)
    await choose(page, 'Everyone')
    await expect(newer(page)).toBeEnabled()
    await menu.click()
    await expect(page.getByRole('link', { name: '2018', exact: true })).toBeVisible()
  })

  test('and a reload and Back keep the scope', async ({ page }) => {
    await openStage(page)
    await choose(page, 'Limon')
    await older(page).click()
    await expect(stageDate(page)).toHaveText(LIMON[1]!)
    await older(page).click()
    await expect(stageDate(page)).toHaveText(LIMON[2]!)
    await expect(position(page, '9 of 11')).toBeVisible()

    await page.reload()
    await expect(stageDate(page)).toHaveText(LIMON[2]!)
    await pressed(page, 'Limon')
    await expect(position(page, '9 of 11')).toBeVisible()

    // Another screen and Back: the same memory, the same scope.
    await leaveStage(page)
    await page.goBack()
    await expect(stageDate(page)).toHaveText(LIMON[2]!)
    await pressed(page, 'Limon')
    expect(await scopeOf(page)).toBe('limon')
  })

  test('and choosing, leaving and stepping replace the history entry, so Back leaves the stage', async ({ page }) => {
    await page.goto('/who-said-it')
    await openStage(page)
    await leaveStage(page)
    await page.getByRole('link', { name: 'Ezeli', exact: true }).click()
    await expect(stageDate(page)).toBeVisible()

    await choose(page, 'Limon')
    await older(page).click()
    await choose(page, 'Karpuz')
    await scopeButton(page, 'Everyone').click()
    await pressed(page, 'Everyone')
    await page.goBack()

    await expect(page).toHaveURL(/\/who-said-it$/)
    expect(await path(page)).toBe('/who-said-it')
  })

  test('and Ezeli opens the newest memory of the scope', async ({ page }) => {
    await openStage(page)
    await choose(page, 'Çilek')
    await expect(stageDate(page)).toHaveText(CILEK)

    await page.getByRole('link', { name: 'Ezeli', exact: true }).click()
    await expect(stageDate(page)).toHaveText(CILEK)
    expect(await scopeOf(page)).toBe('cilek')
    // Limon is in that memory too: it stays, and Newer goes on among theirs.
    await choose(page, 'Limon')
    await expect(stageDate(page)).toHaveText(CILEK)
    await newer(page).click()
    await expect(stageDate(page)).toHaveText(LIMON[9]!)
    await page.getByRole('link', { name: 'Ezeli', exact: true }).click()
    await expect(stageDate(page)).toHaveText(LIMON[0]!)
    await pressed(page, 'Limon')
  })

  test('with a level: the address holds both, Everyone keeps the level, and the old month address is limited to the person', async ({ page }) => {
    await openStage(page)
    await choose(page, 'Limon')
    await yearButton(page, '2023').click()
    await expect.poll(() => levelOf(page)).toBe('2023')
    expect(await scopeOf(page)).toBe('limon')
    await expect(crumbs(page)).toBeVisible()

    await page.reload()
    await expect.poll(() => levelOf(page)).toBe('2023')
    await pressed(page, 'Limon')
    await expect(position(page, /^\d+ of 11$/)).toBeVisible()

    await scopeButton(page, 'Everyone').click()
    await expect.poll(() => scopeOf(page)).toBeNull()
    await expect.poll(() => levelOf(page)).toBe('2023')

    // February 2023 has a memory for everyone (the 1st) and none of Limon's: the next month that has one.
    await page.goto('/timeline/2023-02')
    await expect(stageDate(page)).toHaveText(/^\w+, February \d+, 2023$/)
    await page.goto('/timeline/2023-02?of=limon')
    await expect(stageDate(page)).toHaveText(LIMON[5]!)
    await expect.poll(() => scopeOf(page)).toBe('limon')
    await expect.poll(() => levelOf(page)).toBe('2023-03')
    await expect(position(page, '6 of 11')).toBeVisible()
  })

  test('and play goes from the oldest of the scope, step by step among their memories, and stops at their newest', async ({ page }) => {
    await openStage(page)
    await choose(page, 'Limon')
    await expect(position(page, '11 of 11')).toBeVisible()
    await page.clock.install()
    const play = page.getByRole('button', { name: 'Play' })
    // Lets 4 seconds pass until the stage shows `date` (a step is only asked for once the memory is on show).
    const until = async (date: string) => {
      for (let i = 0; i < 20; i += 1) {
        await page.clock.fastForward(4000)
        if (await expect(stageDate(page)).toHaveText(date, { timeout: 1500 }).then(() => true, () => false)) return
      }
      await expect(stageDate(page)).toHaveText(date)
    }

    // At the newest it starts again from the oldest of the scope, not of the archive.
    await play.click()
    await expect(stageDate(page)).toHaveText(LIMON[10]!)
    await expect(position(page, '1 of 11')).toBeVisible()
    await until(LIMON[9]!)
    await until(LIMON[8]!)
    await expect(position(page, '3 of 11')).toBeVisible()
    await play.click()
    await expect(play).toHaveAttribute('aria-pressed', 'false')

    // From their second newest it walks to their newest and stops there.
    await track(page).focus()
    await page.keyboard.press('End')
    await expect(stageDate(page)).toHaveText(LIMON[0]!)
    await older(page).click()
    await expect(stageDate(page)).toHaveText(LIMON[1]!)
    await play.click()
    await expect(play).toHaveAttribute('aria-pressed', 'true')
    await until(LIMON[0]!)
    await expect(play).toHaveAttribute('aria-pressed', 'false')
    await page.clock.fastForward(10_000)
    await expect(position(page, '11 of 11')).toBeVisible()
  })
})

test.describe('a name on the stage', () => {
  test('makes that person the scope and keeps the memory, whether it is a writer or a sender', async ({ page }) => {
    await openStage(page)
    const date = await stageDate(page).textContent()
    // A name is a target big enough to tap.
    const name = page.getByRole('region', { name: 'Conversation' }).getByRole('link', { name: 'Limon' }).first()
    expect((await name.boundingBox())!.height).toBeGreaterThanOrEqual(44)

    await name.click()

    await expect.poll(() => scopeOf(page)).toBe('limon')
    await pressed(page, 'Limon')
    await expect(stageDate(page)).toHaveText(date!)
    expect(await path(page)).toMatch(/^\/m\//)
    await expect(position(page, '11 of 11')).toBeVisible()

    // The name under the photo is the sender's: it also keeps the memory.
    await page.getByRole('figure').getByRole('link', { name: 'Karpuz' }).first().click()
    await expect.poll(() => scopeOf(page)).toBe('karpuz')
    await pressed(page, 'Karpuz')
    await expect(stageDate(page)).toHaveText(date!)
  })
})

test.describe('the header line of a person', () => {
  test('says how many memories they are in, out of how many, and how many photos they sent', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    const all = await archiveSize(page)
    const banner = page.getByRole('banner')
    await expect(banner.getByText(`${spaced(all)} memories since March 2018`)).toBeVisible()

    await choose(page, 'Limon')
    await expect(banner.getByText(`In 11 of ${spaced(all)} memories, 6 photos sent`)).toBeVisible()
    await choose(page, 'Çilek')
    await expect(banner.getByText(`In 1 of ${spaced(all)} memories, 0 photos sent`)).toBeVisible()
    await scopeButton(page, 'Everyone').click()
    await expect(banner.getByText(`${spaced(all)} memories since March 2018`)).toBeVisible()
    await context.close()
  })

  test('is in Turkish with the browser set to Turkish, and a phone has no room for it', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { locale: 'tr-TR' })
    await expect(stageDate(page)).toBeVisible()
    await page.goto('/?of=limon')
    await expect(page.getByRole('banner').getByText(/^\d+ anıdan 11 tanesinde, 6 fotoğraf gönderdi$/)).toBeVisible()
    await context.close()

    const phone = await openWide(browser, addPerson(fruit('Karpuz')), { width: 390 })
    await phone.page.goto('/?of=limon')
    await expect(stageDate(phone.page)).toBeVisible()
    await expect(phone.page.getByRole('banner').getByText(/photos sent/)).toHaveCount(0)
    await phone.context.close()
  })
})

test.describe('the old addresses and the ones that are not right', () => {
  test('/people is the stage with everyone, and the address is replaced', async ({ page }) => {
    await openStage(page)
    await page.goto('/people')

    await expect(stageDate(page)).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
    await pressed(page, 'Everyone')
  })

  test('/p/<id> is that person on their newest memory, and the address is replaced', async ({ page }) => {
    await openStage(page)
    await page.goto('/p/cilek')

    await expect(stageDate(page)).toHaveText(CILEK)
    await expect(page).toHaveURL(/\/\?of=cilek$/)
    await pressed(page, 'Çilek')
    await expect(position(page, '1 of 1')).toBeVisible()
    // Another person, the same way.
    await page.goto('/p/limon')
    await expect(page).toHaveURL(/\/\?of=limon$/)
    await expect(stageDate(page)).toHaveText(LIMON[0]!)
    await expect(position(page, '11 of 11')).toBeVisible()
  })

  test('a person who is not there is the page that says so, in either form of the address, and its button leaves', async ({ page }) => {
    await openStage(page)
    for (const address of ['/p/nobody', '/?of=nobody', '/m/missing?of=nobody']) {
      await page.goto(address)
      await expect(page.getByRole('heading', { name: 'This person is not here' })).toBeVisible()
      await expect(page.getByText('The address may be wrong, or they are not in the group.')).toBeVisible()
    }
    await page.getByRole('button', { name: 'Newest memory' }).click()
    await expect(stageDate(page)).toBeVisible()
  })

  test('a person who is in no memory says so and leads back to Everyone', async ({ page }) => {
    await openStage(page)
    await page.route(/\/rpc\/timeline_page/, (route) => ((route.request().postDataJSON() as { p_person?: string }).p_person === 'limon' ? route.fulfill({ json: [] }) : route.continue()))
    await page.goto('/?of=limon')

    await expect(page.getByRole('heading', { name: 'No memories yet' })).toBeVisible()
    // There is no strip here, so Add memory is on the page itself, and its popup closes back to the note.
    await page.getByRole('button', { name: 'Add memory' }).click()
    const popup = page.getByRole('dialog', { name: 'Add memory' })
    await expect(popup).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'No memories yet' })).toBeVisible()
    await page.getByRole('button', { name: 'Everyone' }).click()
    await expect(stageDate(page)).toBeVisible()
    expect(await scopeOf(page)).toBeNull()
  })

  test('the Kept scope with nothing kept, opened by its address, says so and offers Add memory', async ({ page }) => {
    await openStage(page)
    await page.goto('/?of=_kept')

    await expect(page.getByRole('heading', { name: 'Nothing kept yet' })).toBeVisible()
    await page.getByRole('button', { name: 'Add memory' }).click()
    await expect(page.getByRole('dialog', { name: 'Add memory' })).toBeVisible()
  })

  test('a person who is in no memory, chosen from the strip or by a memory\'s address, also says so', async ({ page }) => {
    await openStage(page)
    await older(page).click()
    await expect.poll(() => path(page)).toMatch(/^\/m\//)
    const address = await path(page)
    await page.route(/\/rpc\/timeline_(page|place)/, (route) => ((route.request().postDataJSON() as { p_person?: string }).p_person === 'limon'
      ? route.fulfill({ json: route.request().url().includes('timeline_page') ? [] : null }) : route.continue()))

    await scopeButton(page, 'Limon').click()

    await expect(page.getByRole('heading', { name: 'No memories yet' })).toBeVisible()
    await expect.poll(() => scopeOf(page)).toBe('limon')
    await page.getByRole('button', { name: 'Everyone' }).click()
    await expect(stageDate(page)).toBeVisible()

    await page.goto(`${address}?of=limon`)
    await expect(page.getByRole('heading', { name: 'No memories yet' })).toBeVisible()
  })

  test('a session that ended shows the private page, not a missing person', async ({ page }) => {
    const name = fruit('Karpuz')
    await page.goto(addPerson(name))
    await expect(stageDate(page)).toBeVisible()
    expect(ownerCommand(['person', 'relink', '--name', name]).status).toBe(0)

    await page.goto('/?of=limon')

    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    await expect(page.getByText('This person is not here')).toHaveCount(0)
  })
})

const accessToken = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!
    return JSON.parse(localStorage.getItem(key)!).access_token as string
  })

test.describe('what is readable', () => {
  test('with a person is the same as without: nothing to a visitor or an ended session, and only the memories the person is in to a friend', async ({ browser, request }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const name = fruit('Karpuz')
    await page.goto(addPerson(name))
    await expect(stageDate(page)).toBeVisible()
    const headers = { apikey: publishableKey, authorization: `Bearer ${await accessToken(page)}`, 'content-type': 'application/json' }
    const call = (h: Record<string, string>, fn: string, data: object = {}) => request.post(`${apiUrl}/rest/v1/rpc/${fn}`, { headers: h, data })
    const rows = (await (await request.get(`${apiUrl}/rest/v1/timeline?select=key,local_at&order=local_at.desc,key.desc&limit=1000`, { headers })).json()) as { key: string; local_at: string }[]
    const february = rows.find((row) => row.local_at.startsWith('2023-02-01'))!
    const january = rows.find((row) => row.local_at.startsWith('2023-01-22'))!
    const newest = rows[0]!

    // A friend: the counts, the place and the neighbours of the person's scope.
    const scoped = (await (await call(headers, 'timeline_strip', { p_person: 'limon' })).json()) as { total: number; counts: number[]; first: { position: number }; last: { position: number } }
    expect(scoped.total).toBe(11)
    expect(scoped.counts.reduce((a, b) => a + b, 0)).toBe(11)
    expect([scoped.first.position, scoped.last.position]).toEqual([1, 11])
    expect(((await (await call(headers, 'timeline_strip')).json()) as { total: number }).total).toBe(rows.length)
    expect(await (await call(headers, 'timeline_place', { p_key: january.key, p_person: 'limon' })).json()).toMatchObject({ key: january.key, position: 5 })
    // A memory the person is not in: their nearest older one.
    expect(await (await call(headers, 'timeline_place', { p_key: february.key, p_person: 'limon' })).json()).toMatchObject({ key: january.key, position: 5 })
    expect(await (await call(headers, 'timeline_place', { p_key: 'nothing-here', p_person: 'limon' })).json()).toBeNull()
    expect(await (await call(headers, 'timeline_place', { p_at: '2023-02-01T00:00:00', p_person: 'limon' })).json()).toMatchObject({ key: january.key })
    const detail = (await (await call(headers, 'memory_detail', { p_key: february.key, p_person: 'limon' })).json()) as { before: string; after: string }
    expect(detail).toMatchObject({ before: january.key, after: rows.find((row) => row.local_at.startsWith('2023-03-05'))!.key })
    expect(((await (await call(headers, 'memory_detail', { p_key: newest.key, p_person: 'limon' })).json()) as { after: string | null }).after).toBeNull()
    // A person who is not there has no memories.
    expect(await (await call(headers, 'timeline_strip', { p_person: 'nobody' })).json()).toEqual({ total: 0 })
    expect(await (await call(headers, 'timeline_place', { p_key: january.key, p_person: 'nobody' })).json()).toBeNull()

    // The people stay: only the name, the lasting id and the photos, and the person's page.
    const people = (await (await call(headers, 'people_page')).json()) as { id: string }[]
    expect(people.map((p) => p.id)).toEqual(expect.arrayContaining(['cilek', 'fistik', 'incir', 'karpuz', 'limon']))
    for (const person of people) expect(Object.keys(person).sort()).toEqual(['id', 'name', 'photos'])
    const one = await (await call(headers, 'person_page', { p_person: 'limon' })).json()
    expect(Object.keys(one).sort()).toEqual(['first', 'id', 'last', 'name', 'photo_count'])
    // Someone made by `person add` has no lasting id and no scope.
    expect(await (await call(headers, 'person_page', { p_person: name })).json()).toBeNull()
    expect(await (await call(headers, 'timeline_strip', { p_person: name })).json()).toEqual({ total: 0 })

    // A visitor may not call any of them.
    const visitor = { apikey: publishableKey, 'content-type': 'application/json' }
    const listing = { p_newer: false, p_at: null, p_key: null, p_limit: 5, p_person: 'limon' }
    for (const [fn, data] of [['people_page', {}], ['person_page', { p_person: 'limon' }], ['timeline_page', listing], ['timeline_strip', { p_person: 'limon' }], ['timeline_place', { p_key: january.key, p_person: 'limon' }], ['memory_detail', { p_key: january.key, p_person: 'limon' }]] as const) {
      expect((await call(visitor, fn, data)).ok(), fn).toBe(false)
    }

    // The link is replaced: the old token is still inside its lifetime but its session is gone.
    expect(ownerCommand(['person', 'relink', '--name', name]).status).toBe(0)
    expect(await (await call(headers, 'people_page')).json()).toEqual([])
    expect(await (await call(headers, 'person_page', { p_person: 'limon' })).json()).toBeNull()
    expect(await (await call(headers, 'timeline_page', listing)).json()).toEqual([])
    expect(await (await call(headers, 'timeline_strip', { p_person: 'limon' })).json()).toEqual({ total: 0 })
    expect(await (await call(headers, 'timeline_place', { p_key: january.key, p_person: 'limon' })).json()).toBeNull()
    expect(await (await call(headers, 'memory_detail', { p_key: january.key, p_person: 'limon' })).json()).toBeNull()
    await context.close()
  })
})
