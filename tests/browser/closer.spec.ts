// Looking closer on the strip, as a friend uses it, on the made-up archive of closer.setup.ts:
//   2001 to 2025 one memory a year on 15 July; March 2043 has exactly 80 memories, April 2043 exactly 81;
//   2046 has 30 memories in February, May and August; 2050 has three (the last test hides one).
// Things are found by role and name. The bars are read by their `data-count`, the marker is the `i` in
// the slider (see support.ts). Tests run one after another: one of them hides a memory.
import { createClient } from '@supabase/supabase-js'
import { type Browser, type BrowserContextOptions, type Page, expect, test } from '@playwright/test'
import { addPerson, apiUrl, bars, crumbs, dots, expectNoSidewaysScroll, fruit, labelButton, older, newer, openWide, ownerCommand, preview, publishableKey, scopeBar, secretKey, stageDate, strip, track } from './support.ts'

const owner = createClient(apiUrl, secretKey, { auth: { persistSession: false } })
// The place the setup wrote on the memory of 14 March 2043, 10:00.
const PLACE = 'Kıyı Yolu'

// The date as the heading writes it, for a clock time of the archive.
const dateOf = (local: string, lang = 'en-US') => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${local}Z`))
// The memory of 14 March 2043, 10:00 has a place, so its heading says the time too.
const PLACED = '2043-03-14T10:00:00'
const headingOf = (local: string, lang = 'en-US') => (local === PLACED ? new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${local}Z`)) : dateOf(local, lang))
const keyAt = async (local: string) => (await owner.from('timeline').select('key').eq('local_at', local).single()).data!.key as string
// The memory of a clock time, opened by its address (with a level when given): the friend signs in first.
async function openAt(page: Page, local: string, level = '') {
  await page.goto(addPerson(fruit('Karpuz')))
  await expect(stageDate(page)).toBeVisible()
  await page.goto(`/m/${await keyAt(local)}${level ? `?in=${level}` : ''}`)
  await expect(stageDate(page)).toHaveText(headingOf(local))
}
// The same in a window of 1440 px (or `width`), for a test that needs its own: close the context when done.
async function wideAt(browser: Browser, local: string, level = '', options: BrowserContextOptions & { width?: number } = {}) {
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), options)
  await expect(stageDate(page)).toBeVisible()
  await page.goto(`/m/${await keyAt(local)}${level ? `?in=${level}` : ''}`)
  await expect(stageDate(page)).toHaveText(headingOf(local, options.locale === 'tr-TR' ? 'tr-TR' : 'en-US'))
  return { context, page }
}
const url = (page: Page) => new URL(page.url())
const levelOf = (page: Page) => url(page).searchParams.get('in')
const MARCH_FIRST = '2043-03-01T04:00:00'
const MARCH_LAST = '2043-03-31T10:00:00'
const APRIL_FIRST = '2043-04-01T04:00:00'

// The marker as a fraction of the track, 0 at its old end.
async function marker(page: Page) {
  const box = (await track(page).boundingBox())!
  const mark = (await track(page).locator('i').boundingBox())!
  return (mark.x + mark.width / 2 - box.x) / box.width
}
// The memory on show, and the track has caught up with it (a key pressed before that is read against the last memory).
const shows = async (page: Page, local: string) => {
  await expect(stageDate(page)).toHaveText(headingOf(local))
  await expect(track(page)).toHaveAttribute('aria-valuetext', dateOf(local))
}
const time = (local: string) => Date.parse(`${local}Z`)
// Where a moment is along a stretch.
const along = (local: string, from: string, to: string) => (time(local) - time(from)) / (time(to) - time(from))
// The numbers a friend can read on the strip under the track: visible texts only.
async function numbers(page: Page, text: RegExp) {
  return strip(page).getByText(text).evaluateAll((all) => all.filter((each) => getComputedStyle(each).visibility === 'visible').map((each) => { const box = each.getBoundingClientRect(); return { text: each.textContent!, left: box.left, right: box.right } }))
}
const YEAR = /^\d{4}$/
const DAY = /^\d{1,2}$/
const MONTH = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/

for (const [where, open] of [
  ['on a phone', async (page: Page, local: string, level = '') => { await openAt(page, local, level) }],
  ['on a PC', async (page: Page, local: string, level = '') => { await page.setViewportSize({ width: 1440, height: 900 }); await openAt(page, local, level) }],
] as const) {
  test.describe(where, () => {
    test('a year, then a month, then the way back one level at a time, with the labels named', async ({ page }) => {
      await open(page, '2050-03-10T10:00:00')
      // All years: no way back, 96 bars, a button for each year with its count.
      await expect(crumbs(page)).toHaveCount(0)
      await expect(bars(page)).toHaveCount(96)
      await expect(labelButton(page, '2043, 161 memories')).toBeVisible()
      await expect(labelButton(page, '2050, 3 memories')).toBeVisible()
      expect(await levelOf(page)).toBeNull()

      // A year the memory on show is not in: its first memory opens with it.
      await labelButton(page, '2043, 161 memories').click()
      await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
      await expect.poll(() => levelOf(page)).toBe('2043')
      await expect(crumbs(page).getByRole('button')).toHaveText(['All years'])
      await expect(crumbs(page).getByText('2043')).toBeVisible()
      await expect(bars(page)).toHaveCount(96)
      await expect(dots(page)).toHaveCount(0)
      // Twelve months, named with their counts; one with no memories is there too, and is off.
      await expect(strip(page).getByRole('button', { name: /^\w+ 2043, \d+ memories$/ })).toHaveCount(12)
      await expect(labelButton(page, 'January 2043, 0 memories')).toBeDisabled()
      await expect(labelButton(page, 'April 2043, 81 memories')).toBeEnabled()
      for (const month of ['Jan', 'Mar', 'Dec']) await expect(strip(page).getByText(month, { exact: true })).toBeVisible()

      // A month the memory on show is in: it stays, and the strip shows the month with its days.
      await labelButton(page, 'March 2043, 80 memories').click()
      await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
      await expect.poll(() => levelOf(page)).toBe('2043-03')
      await expect(crumbs(page).getByRole('button')).toHaveText(['All years', '2043'])
      await expect(crumbs(page).getByText('March', { exact: true })).toBeVisible()
      await expect(bars(page)).toHaveCount(31)
      await expect(dots(page)).toHaveCount(80)
      // Days are plain numbers: none of them is a button.
      const days = await numbers(page, DAY)
      if (where === 'on a PC') expect(days).toHaveLength(31)
      else {
        expect(days.length).toBeGreaterThanOrEqual(4)
        expect(days.length).toBeLessThanOrEqual(9)
      }
      expect(days[0]!.text).toBe('1')
      // (The one button with a number for its name is "2043" in the way back.)
      await expect(strip(page).getByRole('button', { name: /^\d+$/ })).toHaveCount(1)

      // The way back, one level at a time; the memory on show stays.
      await crumbs(page).getByRole('button', { name: '2043' }).click()
      await expect.poll(() => levelOf(page)).toBe('2043')
      await expect(labelButton(page, 'March 2043, 80 memories')).toBeVisible()
      await expect(crumbs(page).getByRole('button')).toHaveText(['All years'])
      await crumbs(page).getByRole('button', { name: 'All years' }).click()
      await expect.poll(() => levelOf(page)).toBeNull()
      await expect(crumbs(page)).toHaveCount(0)
      await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
      // A press on a month from the year, at a memory outside the month: the month's first memory.
      await labelButton(page, '2043, 161 memories').click()
      await labelButton(page, 'April 2043, 81 memories').click()
      await expect(stageDate(page)).toHaveText(dateOf(APRIL_FIRST))
      await expect.poll(() => levelOf(page)).toBe('2043-04')
    })

    test('the keys do the same: Tab, Enter, the way back, Home, End and the page keys, one label at a time', async ({ page }) => {
      await open(page, MARCH_FIRST)
      // Tab goes from the track to the year buttons; Enter looks closer.
      await track(page).focus()
      await labelButton(page, '2043, 161 memories').focus()
      await page.keyboard.press('Enter')
      await expect.poll(() => levelOf(page)).toBe('2043')
      // The pressed button is gone with the years: the focus is on the track, and a screen reader hears the level.
      await expect(track(page)).toBeFocused()
      await expect(strip(page).getByRole('status')).toHaveText('2043')
      await expect(labelButton(page, 'March 2043, 80 memories')).toBeVisible()
      await page.keyboard.press('Tab')
      await expect(labelButton(page, 'March 2043, 80 memories')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect.poll(() => levelOf(page)).toBe('2043-03')
      await expect(track(page)).toBeFocused()
      await expect(strip(page).getByRole('status')).toHaveText('March 2043')
      // The way back by the keyboard does the same.
      await crumbs(page).getByRole('button', { name: 'All years' }).focus()
      await page.keyboard.press('Enter')
      await expect.poll(() => levelOf(page)).toBeNull()
      await expect(track(page)).toBeFocused()
      await expect(strip(page).getByRole('status')).toHaveText('All years')
      await labelButton(page, '2043, 161 memories').click()
      await labelButton(page, 'March 2043, 80 memories').click()
      await expect.poll(() => levelOf(page)).toBe('2043-03')

      await track(page).focus()
      await page.keyboard.press('End')
      await shows(page, MARCH_LAST)
      await expect.poll(() => levelOf(page)).toBe('2043-03')
      await page.keyboard.press('Home')
      await shows(page, MARCH_FIRST)
      // Page Down: a day on, to the memory nearest 2 March, 04:00 (there is one at that very time).
      await page.keyboard.press('PageDown')
      await shows(page, '2043-03-02T04:00:00')
      await page.keyboard.press('PageUp')
      await shows(page, MARCH_FIRST)

      // In a year, the page keys move a month: 1 April, 04:00 is the first memory of April.
      await crumbs(page).getByRole('button', { name: '2043' }).click()
      await track(page).focus()
      await page.keyboard.press('PageDown')
      await shows(page, APRIL_FIRST)
      await expect.poll(() => levelOf(page)).toBe('2043')
      // Home and End are the ends of the year, not of the archive.
      await page.keyboard.press('End')
      await shows(page, '2043-04-30T10:00:00')
      await page.keyboard.press('Home')
      await shows(page, MARCH_FIRST)

      // At all years the page keys move a year: the memory nearest 1 March 2042 is the one of July 2025.
      await crumbs(page).getByRole('button', { name: 'All years' }).click()
      await track(page).focus()
      await page.keyboard.press('PageUp')
      await shows(page, '2025-07-15T12:00:00')
      await expect.poll(() => levelOf(page)).toBeNull()
    })

    test('the marker is on the strip at every level, and a step out of the stretch moves the strip to the next one of the same level', async ({ page }) => {
      await open(page, MARCH_FIRST)
      const at = async (from: string, to: string, local = MARCH_FIRST) => expect.poll(() => marker(page)).toBeCloseTo(along(local, from, to), 2)
      await at('2001-07-15T12:00:00', '2050-03-10T10:00:01')
      await labelButton(page, '2043, 161 memories').click()
      await at('2043-01-01T00:00:00', '2044-01-01T00:00:00')
      await labelButton(page, 'March 2043, 80 memories').click()
      await at('2043-03-01T00:00:00', '2043-04-01T00:00:00')
      await expect(track(page).locator('i')).toHaveCount(1)

      // One memory older than the first of March 2043 is of July 2025: the strip shows that month.
      await track(page).focus()
      await page.keyboard.press('ArrowLeft')
      await expect(stageDate(page)).toHaveText(dateOf('2025-07-15T12:00:00'))
      await expect.poll(() => levelOf(page)).toBe('2025-07')
      await expect(crumbs(page).getByText('July', { exact: true })).toBeVisible()
      await at('2025-07-01T00:00:00', '2025-08-01T00:00:00', '2025-07-15T12:00:00')
      // Newer is March 2043 again, found by the button this time.
      await newer(page).click()
      await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
      await expect.poll(() => levelOf(page)).toBe('2043-03')

      // The same at the level of a year, from the newest memory of April 2043 to the first of 2046.
      await page.goto(`/m/${await keyAt('2043-04-30T10:00:00')}?in=2043`)
      await expect(stageDate(page)).toHaveText(dateOf('2043-04-30T10:00:00'))
      await page.keyboard.press('Tab')
      await track(page).focus()
      await page.keyboard.press('ArrowRight')
      await expect(stageDate(page)).toHaveText(dateOf('2046-02-01T04:00:00'))
      await expect.poll(() => levelOf(page)).toBe('2046')
      await at('2046-01-01T00:00:00', '2047-01-01T00:00:00', '2046-02-01T04:00:00')
      // The newest memory of a level when the older memory is of the year before: with the button.
      await older(page).click()
      await expect(stageDate(page)).toHaveText(dateOf('2043-04-30T10:00:00'))
      await expect.poll(() => levelOf(page)).toBe('2043')
    })

    test('a press on the track near the edge of a year stays in that year', async ({ page }) => {
      await open(page, '2050-03-10T10:00:00')
      await labelButton(page, '2025, 1 memory').click()
      await expect(stageDate(page)).toHaveText(dateOf('2025-07-15T12:00:00'))
      await expect.poll(() => levelOf(page)).toBe('2025')
      // 8 January 2025 is nearer to July 2024 than to July 2025, but 2024 is not on show.
      const box = (await track(page).boundingBox())!
      await page.mouse.click(box.x + box.width * 0.02, box.y + box.height / 2)
      await page.waitForTimeout(400)
      await expect(stageDate(page)).toHaveText(dateOf('2025-07-15T12:00:00'))
      await expect.poll(() => levelOf(page)).toBe('2025')
      // And at the far end of a month, the month's own last memory.
      await page.goto(`/m/${await keyAt(MARCH_FIRST)}?in=2043-03`)
      const march = (await track(page).boundingBox())!
      await page.mouse.click(march.x + march.width - 1, march.y + march.height / 2)
      await expect(stageDate(page)).toHaveText(dateOf(MARCH_LAST))
      await expect.poll(() => levelOf(page)).toBe('2043-03')
    })
  })
}

test.describe('the address', () => {
  test('carries the level, keeps it on a reload and on coming back, drops what is not a level, and Back from the stage leaves it', async ({ page }) => {
    await page.goto(addPerson(fruit('Karpuz')))
    await page.getByRole('link', { name: 'Import photos', exact: true }).click()
    await expect(page).toHaveURL(/\/import$/)
    await page.getByRole('link', { name: 'Ezeli' }).click()
    await expect(stageDate(page)).toBeVisible()
    const entries = await page.evaluate(() => history.length)

    // A year, then a month: the address changes, and no entry is added.
    await labelButton(page, '2043, 161 memories').click()
    await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
    await expect.poll(() => levelOf(page)).toBe('2043')
    await labelButton(page, 'March 2043, 80 memories').click()
    await expect.poll(() => levelOf(page)).toBe('2043-03')
    expect(url(page).pathname).toMatch(/^\/m\/[0-9a-f]+$/i)
    expect(await page.evaluate(() => history.length)).toBe(entries)

    await page.reload()
    await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
    await expect.poll(() => levelOf(page)).toBe('2043-03')
    await expect(bars(page)).toHaveCount(31)

    // Leaving the stage and coming Back keeps the level.
    await page.getByRole('link', { name: 'Import photos', exact: true }).click()
    await expect(page).toHaveURL(/\/import$/)
    await page.goBack()
    await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
    await expect.poll(() => levelOf(page)).toBe('2043-03')
    await expect(bars(page)).toHaveCount(31)
    // The entry of the stage was replaced, so Back from it leaves for the page before.
    await page.goBack()
    await expect(page).toHaveURL(/\/import$/)
  })

  test('drops a value that is not a year or a month, or does not hold the memory, without an error', async ({ page }) => {
    const march = await keyAt(MARCH_FIRST)
    await page.goto(addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    for (const bad of ['banana', '2043-13', '43', '2043-3', '2020', '2043-04', '']) {
      await page.goto(`/m/${march}?in=${bad}`)
      await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
      await expect(bars(page)).toHaveCount(96)
      await expect.poll(() => levelOf(page), bad).toBeNull()
      await expect(crumbs(page)).toHaveCount(0)
    }
    // A good one is kept, on a memory's address and on the root.
    await page.goto(`/m/${march}?in=2043`)
    await expect(crumbs(page)).toBeVisible()
    await expect.poll(() => levelOf(page)).toBe('2043')
    await page.goto('/?in=2050')
    await expect(stageDate(page)).toHaveText(dateOf('2050-03-10T10:00:00'))
    await expect(crumbs(page)).toBeVisible()
    expect(url(page).pathname).toBe('/')
    await expect.poll(() => levelOf(page)).toBe('2050')
    // On the root, the newest memory is not in 2043: the level goes, the root stays.
    await page.goto('/?in=2043')
    await expect(stageDate(page)).toHaveText(dateOf('2050-03-10T10:00:00'))
    await expect.poll(() => levelOf(page)).toBeNull()
    expect(url(page).pathname).toBe('/')
  })

  test('the old address of a month opens the stage on that month, or on the next memory, or the newest', async ({ page }) => {
    await page.goto(addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    await page.goto('/timeline/2043-03')
    await expect(stageDate(page)).toHaveText(dateOf(MARCH_FIRST))
    await expect.poll(() => levelOf(page)).toBe('2043-03')
    expect(url(page).pathname).toMatch(/^\/m\//)
    await expect(dots(page)).toHaveCount(80)
    // A month with no memory: the first memory after it, with the strip on the month that memory is in.
    await page.goto('/timeline/2043-08')
    await expect(stageDate(page)).toHaveText(dateOf('2046-02-01T04:00:00'))
    await expect.poll(() => levelOf(page)).toBe('2046-02')
    // After the newest: the newest, with the strip on its month.
    await page.goto('/timeline/2060-01')
    await expect(stageDate(page)).toHaveText(dateOf('2050-03-10T10:00:00'))
    await expect.poll(() => levelOf(page)).toBe('2050-03')
  })
})

test.describe('presses that overlap', () => {
  const slow = (page: Page, rpc: RegExp, ms: number) => page.route(rpc, async (route) => {
    await new Promise((done) => setTimeout(done, ms))
    await route.continue().catch(() => {})
  })

  test('of two years pressed one after the other, the last one is shown', async ({ page }) => {
    await openAt(page, MARCH_FIRST)
    await expect(labelButton(page, '2046, 30 memories')).toBeVisible()
    await slow(page, /\/rpc\/timeline_page/, 400)
    await labelButton(page, '2046, 30 memories').click()
    await labelButton(page, '2050, 3 memories').click()
    await shows(page, '2050-01-10T10:00:00')
    await expect.poll(() => levelOf(page)).toBe('2050')
    await page.waitForTimeout(600)
    await shows(page, '2050-01-10T10:00:00')
    expect(levelOf(page)).toBe('2050')
  })

  test('a month pressed right after a step out of it opens that month, not the one the step went to', async ({ page }) => {
    await openAt(page, MARCH_LAST, '2043')
    await shows(page, MARCH_LAST)
    await slow(page, /\/rpc\/timeline_place/, 400)
    await newer(page).click()
    await expect(stageDate(page)).toHaveText(headingOf(APRIL_FIRST))
    // The place of the April memory is not known yet: the press is still read against the memory on show.
    await labelButton(page, 'March 2043, 80 memories').click()
    await shows(page, MARCH_FIRST)
    await expect.poll(() => levelOf(page)).toBe('2043-03')
    await page.waitForTimeout(600)
    expect(levelOf(page)).toBe('2043-03')
  })

  test('an old month address that is left before it has opened changes nothing', async ({ page }) => {
    // "Other years" goes by the old address of a month. Search is pressed before it has opened.
    await openAt(page, '2013-07-15T12:00:00')
    await page.getByText('Other years', { exact: true }).click()
    const year = page.getByRole('link', { name: '2001', exact: true })
    await expect(year).toBeVisible()
    await slow(page, /\/rpc\/timeline_page/, 500)
    await year.click()
    await expect.poll(() => url(page).pathname).toBe('/timeline/2001-07')
    await page.getByRole('link', { name: 'Import photos', exact: true }).click()
    await expect(page).toHaveURL(/\/import$/)
    await page.waitForTimeout(900)
    expect(url(page).pathname).toBe('/import')
    await expect(page).toHaveURL(/\/import$/)
  })
})

test.describe('the dots', () => {
  test('a stretch of exactly 80 memories has 80 dots, one of 81 has none, and a year of 80 or fewer has its own', async ({ page }) => {
    await openAt(page, MARCH_FIRST, '2043-03')
    await expect(dots(page)).toHaveCount(80)
    await expect(bars(page)).toHaveCount(31)
    expect((await bars(page).evaluateAll((all) => all.map((bar) => Number(bar.getAttribute('data-count'))))).reduce((a, b) => a + b, 0)).toBe(80)
    // The memory on show is marked, and only it.
    expect(await dots(page).evaluateAll((all) => all.filter((dot) => dot.getAttribute('aria-current') === 'true').length)).toBe(1)
    await expect(dots(page).first()).toHaveAttribute('aria-current', 'true')
    await expect(dots(page).first()).toHaveAccessibleName(`${dateOf(MARCH_FIRST)}, Seksen 0`)

    await crumbs(page).getByRole('button', { name: '2043' }).click()
    await expect(dots(page)).toHaveCount(0)
    await labelButton(page, 'April 2043, 81 memories').click()
    await expect(stageDate(page)).toHaveText(dateOf(APRIL_FIRST))
    await expect(bars(page)).toHaveCount(30)
    expect((await bars(page).evaluateAll((all) => all.map((bar) => Number(bar.getAttribute('data-count'))))).reduce((a, b) => a + b, 0)).toBe(81)
    await expect(dots(page)).toHaveCount(0)

    // A year of 30: a dot each, and the months with none are off.
    await page.goto(`/m/${await keyAt('2046-05-01T04:00:00')}?in=2046`)
    await expect(dots(page)).toHaveCount(30)
    await expect(labelButton(page, 'May 2046, 10 memories')).toBeEnabled()
    await expect(labelButton(page, 'March 2046, 0 memories')).toBeDisabled()
    // All years: 219 memories, bars only.
    await crumbs(page).getByRole('button', { name: 'All years' }).click()
    await expect(dots(page)).toHaveCount(0)
  })

  test('every dot is reached with Tab, in the order of the dates, though they lie on each other', async ({ browser }) => {
    const { context, page } = await wideAt(browser, MARCH_FIRST, '2043-03')
    await expect(dots(page)).toHaveCount(80)
    const names = await dots(page).evaluateAll((all) => all.map((dot) => dot.getAttribute('aria-label')!))
    await track(page).focus()
    const reached: string[] = []
    for (let i = 0; i < 80; i += 1) {
      await page.keyboard.press('Tab')
      reached.push(await page.evaluate(() => document.activeElement!.getAttribute('aria-label')!))
    }
    expect(reached).toEqual(names)
    expect(new Set(names).size).toBe(80)
    await context.close()
  })

  test('a dot opens its memory; the preview shows the photo, date, place and first line on hover and focus and goes on Escape, blur and leaving', async ({ browser }) => {
    const { context, page } = await wideAt(browser, MARCH_FIRST, '2043-03')
    // The name of a dot says its place too: a screen reader need not wait for the preview.
    const dot = strip(page).getByRole('button', { name: `${dateOf('2043-03-14T10:00:00')}, ${PLACE}, Seksen 35` })
    await expect(dots(page)).toHaveCount(80)
    await expect(preview(page)).toHaveCount(0)

    await dot.hover()
    await expect(preview(page)).toBeVisible()
    await expect(preview(page)).toContainText(dateOf('2043-03-14T10:00:00'))
    await expect(preview(page)).toContainText(PLACE)
    await expect(preview(page)).toContainText('Seksen 35')
    const picture = preview(page).locator('img')
    await expect(picture).toHaveJSProperty('complete', true)
    expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    expect(await picture.getAttribute('src')).toMatch(/\/storage\/v1\/object\/sign\/photos\/.+-thumb\.webp\?token=/)
    // It is tied to the dot, and takes no pointer.
    const id = await preview(page).getAttribute('id')
    await expect(dot).toHaveAttribute('aria-describedby', id!)
    expect(await preview(page).evaluate((card) => getComputedStyle(card).pointerEvents)).toBe('none')
    // It lies inside the window.
    const card = (await preview(page).boundingBox())!
    expect(card.x).toBeGreaterThanOrEqual(0)
    expect(card.x + card.width).toBeLessThanOrEqual(1440)

    // Escape, leaving with the pointer.
    await page.keyboard.press('Escape')
    await expect(preview(page)).toHaveCount(0)
    await page.mouse.move(5, 5)
    await dot.hover()
    await expect(preview(page)).toBeVisible()
    await page.mouse.move(5, 5)
    await expect(preview(page)).toHaveCount(0)
    await expect(dot).not.toHaveAttribute('aria-describedby')

    // Focus by the keyboard shows it; blur takes it away. A memory without a place shows none.
    await track(page).focus()
    await page.keyboard.press('Tab')
    await expect(preview(page)).toBeVisible()
    await expect(preview(page)).toContainText('Seksen 0')
    await expect(preview(page)).not.toContainText(PLACE)
    await expect(dots(page).first()).toHaveAttribute('aria-describedby', (await preview(page).getAttribute('id'))!)
    await dots(page).first().evaluate((element) => (element as HTMLElement).blur())
    await expect(preview(page)).toHaveCount(0)
    await track(page).focus()
    await page.keyboard.press('Tab')
    await expect(preview(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(preview(page)).toHaveCount(0)

    // Pressing the dot opens its memory and marks it.
    await dot.click()
    await expect(stageDate(page)).toHaveText(headingOf(PLACED))
    await expect(dot).toHaveAttribute('aria-current', 'true')
    await expect(page.getByText(PLACE).first()).toBeVisible()
    await expect.poll(() => levelOf(page)).toBe('2043-03')
    await context.close()
  })
})

test.describe('on a phone', () => {
  test('a tap on a dot opens the memory; a finger that scrolls the page over a dot opens nothing; the preview stays inside the window', async ({ page }) => {
    await openAt(page, '2050-03-10T10:00:00', '2050')
    await expect(dots(page)).toHaveCount(3)
    const january = dots(page).first()
    const box = (await january.boundingBox())!
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]

    await touch('touchStart', [{ x, y }])
    for (let moved = 1; moved <= 12; moved += 1) await touch('touchMove', [{ x, y: y - moved * 12 }])
    await touch('touchEnd', [])
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
    await page.waitForTimeout(300)
    await expect(stageDate(page)).toHaveText(dateOf('2050-03-10T10:00:00'))

    // A tap opens it; there is no hover on a touch screen, so no preview stays on the page.
    await page.evaluate(() => scrollTo(0, 0))
    await page.touchscreen.tap(x, y)
    await expect(stageDate(page)).toHaveText(dateOf('2050-01-10T10:00:00'))
    await expect(preview(page)).toHaveCount(0)

    // The preview of the dots at either end of a crowded month stays inside the window (the dot of the
    // first memory lies under the next ones, so the mouse is forced onto the place).
    await page.goto(`/m/${await keyAt(MARCH_FIRST)}?in=2043-03`)
    await expect(dots(page)).toHaveCount(80)
    for (const dot of [dots(page).first(), dots(page).last()]) {
      await dot.hover({ force: true })
      await expect(preview(page)).toBeVisible()
      const card = (await preview(page).boundingBox())!
      expect(card.x).toBeGreaterThanOrEqual(0)
      expect(card.x + card.width).toBeLessThanOrEqual(390)
      await page.mouse.move(200, 100)
      await expect(preview(page)).toHaveCount(0)
    }
    await expectNoSidewaysScroll(page)
  })

  test('the labels do not touch: twenty-eight years, twelve months and thirty-one days on 390 px', async ({ page }) => {
    await openAt(page, '2050-03-10T10:00:00')
    const edge = (await track(page).boundingBox())!
    const fit = (read: { left: number; right: number }[]) => {
      for (const [i, each] of read.entries()) {
        expect(each.left).toBeGreaterThanOrEqual(edge.x - 1)
        expect(each.right).toBeLessThanOrEqual(edge.x + edge.width + 1)
        if (read[i + 1]) expect(read[i + 1]!.left - each.right).toBeGreaterThanOrEqual(2)
      }
    }
    // 28 buttons of about 13 px: some keep their number, none lie on another.
    await expect(strip(page).getByRole('button', { name: /^\d{4}, / })).toHaveCount(28)
    const years = await numbers(page, YEAR)
    expect(years.length).toBeGreaterThanOrEqual(5)
    expect(years.length).toBeLessThan(28)
    fit(years)
    await page.goto(`/m/${await keyAt(MARCH_FIRST)}?in=2043`)
    await expect(labelButton(page, 'March 2043, 80 memories')).toBeVisible()
    const months = await numbers(page, MONTH)
    expect(months).toHaveLength(12)
    fit(months)
    await page.goto(`/m/${await keyAt(MARCH_FIRST)}?in=2043-03`)
    await expect(dots(page)).toHaveCount(80)
    const days = await numbers(page, DAY)
    expect(days.length).toBeGreaterThanOrEqual(4)
    expect(days.length).toBeLessThanOrEqual(9)
    fit(days)
    // Each month button is as wide as its stretch of the track: 31 days of 365 is more than 28.
    await page.goto(`/m/${await keyAt(MARCH_FIRST)}?in=2043`)
    await expect(labelButton(page, 'March 2043, 80 memories')).toBeVisible()
    const widths = await strip(page).getByRole('button', { name: /^\w+ 2043, / }).evaluateAll((all) => all.map((each) => each.getBoundingClientRect().width))
    expect(widths).toHaveLength(12)
    expect(widths[0]!).toBeGreaterThan(widths[1]!)
    expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(edge.width, 0)
  })
})

test.describe('the strip keeps its counts for each stretch', () => {
  test('nothing counted for another stretch is shown while a month is on its way, and a failed one is asked again with the next memory', async ({ page }) => {
    await openAt(page, MARCH_FIRST, '2043')
    await expect(bars(page)).toHaveCount(96)
    // This test makes the network answer late and then fail, which the database never does by itself.
    let release!: () => void
    const gate = new Promise<void>((done) => (release = done))
    const asked: string[] = []
    await page.route(/\/rpc\/timeline_strip/, async (route) => {
      const body = route.request().postDataJSON() as { p_from?: string }
      if (body.p_from !== '2043-03-01T00:00:00') return route.continue()
      asked.push('month')
      await gate
      await route.continue()
    })
    await labelButton(page, 'March 2043, 80 memories').click()
    await expect.poll(() => levelOf(page)).toBe('2043-03')
    // The year's bars and dots are not the month's: until the month's counts come there are none.
    await page.waitForTimeout(300)
    await expect(bars(page)).toHaveCount(0)
    await expect(dots(page)).toHaveCount(0)
    release()
    await expect(bars(page)).toHaveCount(31)
    await expect(dots(page)).toHaveCount(80)

    // A failed request: nothing on the track, but older and newer work, and the next memory asks again.
    await page.unroute(/\/rpc\/timeline_strip/)
    await page.route(/\/rpc\/timeline_strip/, (route) => ((route.request().postDataJSON() as { p_from?: string }).p_from === '2043-04-01T00:00:00' ? route.abort() : route.continue()))
    await crumbs(page).getByRole('button', { name: '2043' }).click()
    await labelButton(page, 'April 2043, 81 memories').click()
    await expect(stageDate(page)).toHaveText(dateOf(APRIL_FIRST))
    await expect(bars(page)).toHaveCount(0)
    await expect(labelButton(page, /memories$/)).toHaveCount(0)
    await page.unroute(/\/rpc\/timeline_strip/)
    await newer(page).click()
    await expect(bars(page)).toHaveCount(30)
    await expect(track(page)).toBeVisible()
  })

  test('the counts of a month are asked again after five minutes, when the next memory opens, and not before', async ({ page }) => {
    await openAt(page, MARCH_FIRST, '2043-03')
    let asked = 0
    await page.route(/\/rpc\/timeline_strip/, (route) => {
      if ((route.request().postDataJSON() as { p_from?: string }).p_from === '2043-03-01T00:00:00') asked += 1
      return route.continue()
    })
    await page.clock.install()
    await page.clock.fastForward('01:00')
    await newer(page).click()
    await expect(page.getByRole('status')).toHaveText(/./)
    expect(asked).toBe(0)
    await page.clock.fastForward('06:00')
    await newer(page).click()
    await expect.poll(() => asked).toBe(1)
  })

  test('a drag in a month asks for one place at a time, and always inside the month', async ({ page }) => {
    await openAt(page, MARCH_FIRST, '2043-03')
    let inFlight = 0
    let most = 0
    const asked: { p_from?: string; p_to?: string }[] = []
    await page.route(/\/rpc\/timeline_place/, async (route) => {
      asked.push(route.request().postDataJSON() as { p_from?: string; p_to?: string })
      inFlight += 1
      most = Math.max(most, inFlight)
      await new Promise((done) => setTimeout(done, 100))
      await route.continue()
      inFlight -= 1
    })
    const box = (await track(page).boundingBox())!
    const at = (fraction: number) => ({ x: box.x + 0.2 + (box.width - 0.4) * fraction, y: box.y + box.height / 2 })
    await page.mouse.move(at(0.05).x, at(0.05).y)
    await page.mouse.down()
    for (let step = 0; step <= 30; step += 1) await page.mouse.move(at(0.05 + step / 40).x, at(0.05 + step / 40).y)
    await page.mouse.up()
    await expect(page.getByRole('status')).toHaveText(/./)
    expect(most).toBe(1)
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.length).toBeLessThan(31)
    for (const each of asked) expect(each).toMatchObject({ p_from: '2043-03-01T00:00:00', p_to: '2043-04-01T00:00:00' })
    await expect.poll(() => levelOf(page)).toBe('2043-03')
  })
})

test.describe('Other years', () => {
  test('on a phone its list is fully above the strip, and a year goes to the same month of that year', async ({ page }) => {
    await openAt(page, '2013-07-15T12:00:00')
    const menu = page.getByText('Other years', { exact: true })
    await menu.click()
    const years = page.getByRole('link', { name: /^\d{4}$/ })
    await expect(years).toHaveCount(24)
    // The list is in view without scrolling by hand, and every entry can be reached above the strip.
    await expect(years.first()).toBeInViewport()
    const edge = (await strip(page).boundingBox())!
    for (const entry of [years.first(), years.last()]) {
      await entry.scrollIntoViewIfNeeded()
      const box = (await entry.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(edge.y)
      expect(await entry.evaluate((link) => { const rect = link.getBoundingClientRect(); return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === link })).toBe(true)
    }
    await expectNoSidewaysScroll(page)
    await years.last().focus()
    expect(await years.last().evaluate((link) => { const rect = link.getBoundingClientRect(); return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === link })).toBe(true)

    await years.last().click()
    await expect(stageDate(page)).toHaveText(dateOf('2001-07-15T12:00:00'))
    await expect.poll(() => levelOf(page)).toBe('2001-07')
    await expect(crumbs(page).getByText('July', { exact: true })).toBeVisible()
  })
})

test.describe('sizes and looks', () => {
  test('the strip is as high at all years as before, and looking closer adds the way back: at the left of the top row wide, in a row of its own narrow', async ({ browser, page }) => {
    // Narrow: 216 px at all years (the row of scope buttons included), with no row for the way back; 252 px when looking closer.
    await openAt(page, MARCH_FIRST)
    expect((await strip(page).boundingBox())!.height).toBe(216)
    await expect(crumbs(page)).toHaveCount(0)
    await labelButton(page, '2043, 161 memories').click()
    await expect(crumbs(page)).toBeVisible()
    const box = (await strip(page).boundingBox())!
    expect(box.height).toBe(252)
    expect(box.y + box.height).toBe(844)
    const [back, row] = [(await older(page).boundingBox())!, (await crumbs(page).boundingBox())!]
    expect(row.y).toBeGreaterThanOrEqual(back.y + back.height)
    expect(row.y + row.height).toBeLessThanOrEqual(box.y + 150)
    // The page's last content (the comment field) stays above the taller strip.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    const field = (await page.getByRole('textbox', { name: 'Add your note' }).boundingBox())!
    expect(field.y + field.height).toBeLessThanOrEqual((await strip(page).boundingBox())!.y)
    await labelButton(page, 'March 2043, 80 memories').click()
    expect((await strip(page).boundingBox())!.height).toBe(252)
    await crumbs(page).getByRole('button', { name: 'All years' }).click()
    await expect(crumbs(page)).toHaveCount(0)
    expect((await strip(page).boundingBox())!.height).toBe(216)

    // Wide: 212 px at every level, and 196 px in a window under 780 px high; the scope buttons and then the way back are at the
    // left of the top row and the count at its right.
    const { context, page: wide } = await wideAt(browser, MARCH_FIRST)
    for (const level of ['', '2043', '2043-03']) {
      await wide.goto(`/m/${await keyAt(MARCH_FIRST)}${level ? `?in=${level}` : ''}`)
      await expect(stageDate(wide)).toHaveText(dateOf(MARCH_FIRST))
      expect((await strip(wide).boundingBox())!.height).toBe(212)
    }
    const top = (await crumbs(wide).boundingBox())!
    const count = (await strip(wide).getByText(/ of 219$/).boundingBox())!
    const edge = (await strip(wide).boundingBox())!
    // The scope buttons come first in the row; the way back follows them.
    const whose = (await scopeBar(wide).boundingBox())!
    expect(whose.x).toBeLessThan(edge.x + 200)
    expect(top.x).toBeGreaterThanOrEqual(whose.x + whose.width - 1)
    expect(count.x).toBeGreaterThan(edge.x + edge.width - 300)
    expect(Math.abs(top.y + top.height / 2 - (count.y + count.height / 2))).toBeLessThan(4)
    await wide.setViewportSize({ width: 1440, height: 760 })
    expect((await strip(wide).boundingBox())!.height).toBe(196)
    await context.close()
  })

  for (const width of [390, 900, 1440, 1920]) {
    test(`does not scroll sideways at ${width} px at any level, with the preview open`, async ({ browser }) => {
      const { context, page } = await wideAt(browser, MARCH_LAST, '', { width })
      for (const level of ['', '2043', '2043-03']) {
        await page.goto(`/m/${await keyAt(MARCH_LAST)}${level ? `?in=${level}` : ''}`)
        await expect(stageDate(page)).toHaveText(dateOf(MARCH_LAST))
        await expect(bars(page)).toHaveCount(level === '2043-03' ? 31 : 96)
        await expectNoSidewaysScroll(page)
        if (level === '2043-03') {
          await dots(page).last().hover({ force: true })
          await expect(preview(page)).toBeVisible()
          const card = (await preview(page).boundingBox())!
          expect(card.x).toBeGreaterThanOrEqual(0)
          expect(card.x + card.width).toBeLessThanOrEqual(width)
          await expectNoSidewaysScroll(page)
        }
      }
      await context.close()
    })
  }

  test('with the device set to less motion nothing on the strip grows, slides or turns at any level', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
    await context.addInitScript(() => {
      const seen: string[] = []
      ;(window as unknown as { seen: string[] }).seen = seen
      for (const name of ['animationstart', 'transitionrun']) document.addEventListener(name, (event) => seen.push(`${name} ${(event.target as Element).tagName}`), true)
    })
    const page = await context.newPage()
    await page.goto(addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    await page.goto(`/m/${await keyAt(MARCH_FIRST)}`)
    await labelButton(page, '2043, 161 memories').click()
    await labelButton(page, 'March 2043, 80 memories').click()
    await expect(dots(page)).toHaveCount(80)
    await dots(page).nth(30).hover()
    await expect(preview(page)).toBeVisible()
    await dots(page).nth(30).click()
    await track(page).focus()
    await page.keyboard.press('ArrowRight')
    await crumbs(page).getByRole('button', { name: '2043' }).click()
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([])
    await context.close()
  })

  test('in Turkish the way back, the months, the dots and the counts are in that language', async ({ browser }) => {
    const { context, page } = await wideAt(browser, MARCH_FIRST, '2043', { locale: 'tr-TR' })
    await expect(crumbs(page).getByRole('button', { name: 'Tüm yıllar' })).toBeVisible()
    await expect(labelButton(page, 'Mart 2043, 80 anı')).toBeVisible()
    await expect(labelButton(page, 'Ocak 2043, 0 anı')).toBeDisabled()
    for (const month of ['Oca', 'Mar', 'Ağu']) await expect(strip(page).getByText(month, { exact: true })).toBeVisible()
    await labelButton(page, 'Mart 2043, 80 anı').click()
    await expect(crumbs(page).getByText('Mart', { exact: true })).toBeVisible()
    await expect(dots(page).first()).toHaveAccessibleName(`${dateOf(MARCH_FIRST, 'tr-TR')}, Seksen 0`)
    await dots(page).first().hover({ force: true })
    await expect(preview(page)).toContainText(dateOf(MARCH_FIRST, 'tr-TR'))
    await context.close()
  })

  test('the way back, the labels, the dots and the preview are clear in both themes', async ({ browser }) => {
    const rgb = (text: string) => text.match(/[\d.]+/g)!.slice(0, 3).map(Number)
    const lin = (v: number) => ((v / 255) <= 0.03928 ? v / 255 / 12.92 : (((v / 255) + 0.055) / 1.055) ** 2.4)
    const light = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!)
    const ratio = (a: string, b: string) => (Math.max(light(rgb(a)), light(rgb(b))) + 0.05) / (Math.min(light(rgb(a)), light(rgb(b))) + 0.05)
    for (const colorScheme of ['dark', 'light'] as const) {
      const { context, page } = await wideAt(browser, '2043-03-14T10:00:00', '2043-03', { colorScheme })
      await expect(dots(page)).toHaveCount(80)
      const background = await strip(page).evaluate((element) => getComputedStyle(element).backgroundColor)
      const colour = (locator: ReturnType<typeof strip>) => locator.first().evaluate((element) => getComputedStyle(element).color)
      // Text: 4.5 to 1 on the strip.
      expect(ratio(await colour(crumbs(page).getByRole('button')), background)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(await colour(crumbs(page).getByText('March')), background)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(await colour(strip(page).getByText('15', { exact: true })), background)).toBeGreaterThanOrEqual(4.5)
      // The dots (3 to 1 for a mark), the one on show in the accent.
      const dotColour = (locator: ReturnType<typeof strip>) => locator.evaluate((element) => getComputedStyle(element, '::before').backgroundColor)
      expect(ratio(await dotColour(dots(page).first()), background)).toBeGreaterThanOrEqual(3)
      const current = strip(page).getByRole('button', { name: `${dateOf('2043-03-14T10:00:00')}, ${PLACE}, Seksen 35` })
      await current.click()
      expect(ratio(await dotColour(current), background)).toBeGreaterThanOrEqual(3)
      // The preview.
      await current.hover()
      await expect(preview(page)).toBeVisible()
      const card = await preview(page).evaluate((element) => getComputedStyle(element).backgroundColor)
      expect(ratio(await colour(preview(page).getByText(PLACE)), card)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(await colour(preview(page).getByText('Seksen 35')), card)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(await colour(preview(page).locator('p').first()), card)).toBeGreaterThanOrEqual(4.5)
      await context.close()
    }
  })
})

// The last two tests change the data: they hide a memory, and end a session.
test.describe('hiding and the database functions', () => {
  // The last test reads what the first one hid.
  test.describe.configure({ mode: 'serial' })
  test('a hidden memory has no dot and is not counted at any level', async ({ browser }) => {
    const newest = await keyAt('2050-03-10T10:00:00')
    const { context, page } = await wideAt(browser, '2050-01-10T10:00:00', '2050')
    await expect(dots(page)).toHaveCount(3)
    await expect(strip(page).getByText(/ of 219$/)).toBeVisible()
    await expect(labelButton(page, '2050, 3 memories')).toHaveCount(0)
    await crumbs(page).getByRole('button', { name: 'All years' }).click()
    await expect(labelButton(page, '2050, 3 memories')).toBeVisible()
    await labelButton(page, '2050, 3 memories').click()

    expect(ownerCommand(['hide', `/m/${newest}`, '--yes']).status).toBe(0)
    // The counts are read again once five minutes old, when the next memory opens.
    await page.clock.install()
    await page.clock.fastForward('06:00')
    await newer(page).click()
    await expect(strip(page).getByText(/ of 218$/)).toBeVisible()
    await expect(dots(page)).toHaveCount(2)
    await expect(strip(page).getByRole('button', { name: /March 10, 2050/ })).toHaveCount(0)
    expect((await bars(page).evaluateAll((all) => all.map((bar) => Number(bar.getAttribute('data-count'))))).reduce((a, b) => a + b, 0)).toBe(2)
    await expect(labelButton(page, 'March 2050, 0 memories')).toBeDisabled()
    await crumbs(page).getByRole('button', { name: 'All years' }).click()
    await expect(labelButton(page, '2050, 2 memories')).toBeVisible()
    await context.close()
  })

  test('the changed functions give a visitor nothing, hold to 80, send no hidden memory, and give nothing once the session has ended', async ({ browser, request }) => {
    const name = fruit('Karpuz')
    const { context, page } = await openWide(browser, addPerson(name))
    await expect(stageDate(page)).toBeVisible()
    const token = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((each) => each.endsWith('-auth-token'))!
      return JSON.parse(localStorage.getItem(key)!).access_token as string
    })
    const call = (headers: Record<string, string>, fn: string, data: object = {}) => request.post(`${apiUrl}/rest/v1/rpc/${fn}`, { headers: { ...headers, 'content-type': 'application/json' }, data })
    const friend = { apikey: publishableKey, authorization: `Bearer ${token}` }
    type Stretch = { total: number; count: number; first: { key: string; position: number }; last: { position: number }; memories?: { key: string; at: string; photo: string | null; line: string | null; place: string | null }[]; months: Record<string, number> }
    const strip = async (from?: string, to?: string) => (await (await call(friend, 'timeline_strip', { p_from: from, p_to: to, p_slices: 12 })).json()) as Stretch

    const march = await strip('2043-03-01T00:00:00', '2043-04-01T00:00:00')
    expect(march.count).toBe(80)
    expect(march.memories).toHaveLength(80)
    expect(march.memories![0]).toMatchObject({ at: MARCH_FIRST, line: 'Seksen 0', place: null })
    expect(march.memories![0]!.photo).toMatch(/-thumb\.webp$/)
    expect(march.memories!.find((each) => each.at === '2043-03-14T10:00:00')!.place).toBe(PLACE)
    expect(march.memories!.map((each) => each.at)).toEqual([...march.memories!.map((each) => each.at)].sort())
    expect(march.first).toMatchObject({ key: await keyAt(MARCH_FIRST) })
    expect(march.last.position - march.first.position).toBe(79)
    // 81 and more: the number, and none of the memories.
    for (const [from, to, count] of [['2043-04-01T00:00:00', '2043-05-01T00:00:00', 81], ['2043-01-01T00:00:00', '2044-01-01T00:00:00', 161], [undefined, undefined, 218]] as const) {
      const bigger = await strip(from, to)
      expect(bigger.count).toBe(count)
      expect(bigger).not.toHaveProperty('memories')
    }
    // The memory hidden by the test before is not in a stretch of 2050, in the numbers or the list.
    const hidden = await strip('2050-01-01T00:00:00', '2051-01-01T00:00:00')
    expect(hidden.count).toBe(2)
    expect(hidden.memories!.map((each) => each.at)).toEqual(['2050-01-10T10:00:00', '2050-02-10T10:00:00'])
    expect(hidden.months).toEqual({ '2050-01': 1, '2050-02': 1 })
    expect(hidden.total).toBe(218)

    // The nearest memory inside a stretch: 8 January 2025 is nearer to July 2024 than to July 2025.
    const place = async (data: object) => (await (await call(friend, 'timeline_place', data)).json()) as { key: string; at: string } | null
    expect((await place({ p_at: '2025-01-08T00:00:00' }))!.at).toBe('2024-07-15T12:00:00')
    expect((await place({ p_at: '2025-01-08T00:00:00', p_from: '2025-01-01T00:00:00', p_to: '2026-01-01T00:00:00' }))!.at).toBe('2025-07-15T12:00:00')
    expect(await place({ p_at: '2025-01-08T00:00:00', p_from: '2025-08-01T00:00:00', p_to: '2025-09-01T00:00:00' })).toBeNull()

    for (const [fn, data] of [['timeline_strip', { p_from: '2043-03-01T00:00:00', p_to: '2043-04-01T00:00:00' }], ['timeline_place', { p_at: '2043-03-06T00:00:00', p_from: '2043-03-01T00:00:00', p_to: '2043-04-01T00:00:00' }]] as const) {
      expect((await call({ apikey: publishableKey }, fn, data)).ok(), fn).toBe(false)
    }
    expect(ownerCommand(['person', 'relink', '--name', name]).status).toBe(0)
    expect(await (await call(friend, 'timeline_strip', { p_from: '2043-03-01T00:00:00', p_to: '2043-04-01T00:00:00' })).json()).toEqual({ total: 0 })
    expect(await place({ p_at: '2043-03-06T00:00:00', p_from: '2043-03-01T00:00:00', p_to: '2043-04-01T00:00:00' })).toBeNull()
    await context.close()
  })
})
