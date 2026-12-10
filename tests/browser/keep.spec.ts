// Keep and the Kept scope, as a friend uses them, on the made-up archive of keep.setup.ts:
//   15 July of 2010 to 2017 one memory a year (eight), and March 2043 with 85 memories (more than 80, so
//   the strip draws marks there and no dots); 93 memories in all.
// Each size (phone, PC) has a person of its own and runs one test after another: a test starts from what
// the one before it kept. Things are found by role and name; the marks the strip draws where it has no
// dots are decoration and are found by `data-mark` (see support.ts). The address is always polled.
import { createClient } from '@supabase/supabase-js'
import { type Browser, type BrowserContext, type Page, expect, test } from '@playwright/test'
import { addPerson, apiUrl, appUrl, barTotal, dots, expectNoSidewaysScroll, fruit, keepButton, keepRow, keptDots, labelButton, marks, newer, older, position, scopeBar, scopeButton, scopeOf, secretKey, stageDate, strip, track } from './support.ts'

const owner = createClient(apiUrl, secretKey, { auth: { persistSession: false } })
const dateOf = (local: string, lang = 'en-US') => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${local}Z`))
const year = (n: number) => `${n}-07-15T12:00:00`
const keyAt = async (local: string) => (await owner.from('timeline').select('key').eq('local_at', local).single()).data!.key as string
// The memories of March 2043, oldest first: [0] is the first, [84] the newest of the archive.
const march = async () => (await owner.from('timeline').select('key, local_at').gte('local_at', '2043-03-01').order('local_at')).data!.map((row) => ({ key: row.key as string, local: row.local_at as string }))
const menu = (page: Page) => page.getByRole('button', { name: /^(Menu|Menü): / })

// Opens the memory of a clock time (with a scope or a level when given) and waits until it shows.
async function openAt(page: Page, local: string, query = '', lang = 'en-US') {
  await page.goto(`/m/${await keyAt(local)}${query}`)
  await expect(stageDate(page)).toHaveText(dateOf(local, lang))
}
// The button's word is its state; it is not a pressed button as well, which would say the state twice.
const kept = (page: Page) => expect(keepButton(page)).toHaveAccessibleName(/^(Kept|Saklandı)$/)
const notKept = (page: Page) => expect(keepButton(page)).toHaveAccessibleName(/^(Keep|Sakla)$/)
const isKept = async (page: Page) => /^(Kept|Saklandı)$/.test((await keepButton(page).textContent()) ?? '')
const chosen = (page: Page, name: string | RegExp) => expect(scopeButton(page, name)).toHaveAttribute('aria-pressed', 'true')
const levelOf = (page: Page) => page.evaluate(() => new URLSearchParams(location.search).get('in'))
// Keeps the memory on show, if it is not kept, and waits for the save to be done.
const saved = (page: Page, method: 'POST' | 'DELETE') => page.waitForResponse((response) => response.url().includes('/rest/v1/keeps') && response.request().method() === method)
async function keepIt(page: Page) {
  if (await isKept(page)) return
  const done = saved(page, 'POST')
  await keepButton(page).click()
  await done
  await kept(page)
}
// Presses Keep; what it returns is awaited when the save is to be done (the button shows the new state before).
async function press(page: Page) {
  const done = saved(page, (await isKept(page)) ? 'DELETE' : 'POST')
  await keepButton(page).click()
  return done
}
// Lets go of the memory on show (a kept one) and waits for the save.
async function letGo(page: Page) {
  const done = saved(page, 'DELETE')
  await keepButton(page).click()
  await done
  await notKept(page)
}
const NOTHING = 'Nothing kept yet. The Keep button under the conversation keeps a memory.'

// A window of its own at a size, signed in through the link. Close the context when done.
async function windowAt(browser: Browser, link: string, width: number, height: number, locale = 'en-US') {
  const context = await browser.newContext({ viewport: { width, height }, baseURL: appUrl, locale })
  const page = await context.newPage()
  await page.goto(link)
  await expect(stageDate(page)).toBeVisible()
  return { context, page }
}

for (const [where, width, height] of [['on a phone', 390, 844], ['on a PC', 1440, 900]] as const) {
  test.describe(`Keep ${where}`, () => {
    test.describe.configure({ mode: 'serial' })
    let context: BrowserContext
    let page: Page
    let link: string
    test.beforeAll(async ({ browser }) => {
      link = addPerson(fruit('Kiraz'))
      ;({ context, page } = await windowAt(browser, link, width, height))
    })
    test.afterAll(async () => { await context.close() })

    test('a press keeps the memory at once, it is still kept after a reload, and a second press undoes it', async () => {
      await openAt(page, year(2012))
      await expect(keepButton(page)).toHaveText('Keep')
      await notKept(page)
      // The save is held back: the button already shows the new state.
      await page.route('**/rest/v1/keeps*', async (route) => { await new Promise((done) => setTimeout(done, 1500)); await route.continue() })
      const first = saved(page, 'POST')
      await keepButton(page).click()
      await expect(keepButton(page)).toHaveText('Kept', { timeout: 700 })
      await kept(page)
      await expect(keepButton(page)).not.toHaveAttribute('aria-pressed')
      await first
      await page.unrouteAll({ behavior: 'wait' })
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await kept(page)
      await expect(keepButton(page)).toHaveText('Kept')

      await letGo(page)
      await expect(keepButton(page)).toHaveText('Keep')
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await notKept(page)

      // Kept again, with the others the later tests need: 2012, 2014 and 2016, and one of March 2043.
      for (const local of [year(2012), year(2014), year(2016)]) {
        await openAt(page, local)
        await keepIt(page)
      }
      const mid = (await march())[50]!
      await page.goto(`/m/${mid.key}`)
      await expect(stageDate(page)).toHaveText(dateOf(mid.local))
      await keepIt(page)
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await kept(page)
    })

    test('a save that fails puts the button back and says so, for a keep and for undoing one', async () => {
      await openAt(page, year(2011))
      await page.route('**/rest/v1/keeps*', async (route) => { await new Promise((done) => setTimeout(done, 300)); await route.fulfill({ status: 500, json: { message: 'no' } }) })
      await keepButton(page).click()
      await kept(page)
      await expect(page.getByRole('alert').filter({ hasText: 'Could not save your keep. Try again.' })).toBeVisible()
      await notKept(page)
      await expect(keepButton(page)).toHaveText('Keep')
      // The next press asks again: the line goes away.
      await page.unrouteAll({ behavior: 'wait' })
      await keepIt(page)
      await expect(page.getByRole('alert').filter({ hasText: 'Could not save your keep' })).toHaveCount(0)
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await kept(page)

      // Undoing it fails the same way: it goes back to kept.
      await page.route('**/rest/v1/keeps*', (route) => route.fulfill({ status: 500, json: { message: 'no' } }))
      await keepButton(page).click()
      await expect(page.getByRole('alert').filter({ hasText: 'Could not save your keep' })).toBeVisible()
      await kept(page)
      await page.unrouteAll({ behavior: 'wait' })
      // Leave 2011 as it was: not kept.
      await letGo(page)
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await notKept(page)
    })

    test('two fast presses end in the state of the last one', async () => {
      await openAt(page, year(2013))
      // A slow save, so the second press comes while the first is still on its way.
      await page.route('**/rest/v1/keeps*', async (route) => { await new Promise((done) => setTimeout(done, 400)); await route.continue() })
      // Two presses end not kept: the keep may or may not have been sent, and nothing is left behind.
      await keepButton(page).click()
      await keepButton(page).click()
      await notKept(page)
      await page.waitForTimeout(1500)
      await notKept(page)
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await notKept(page)
      // Three presses end kept.
      await keepButton(page).click()
      await keepButton(page).click()
      await keepButton(page).click()
      await kept(page)
      await page.waitForTimeout(1500)
      await page.unrouteAll({ behavior: 'wait' })
      await page.reload()
      await expect(stageDate(page)).toBeVisible()
      await kept(page)
      // Back to not kept for the tests after.
      await letGo(page)
    })

    test('the button is 44 px high, clear of the comment field and What if, and the page does not scroll sideways', async () => {
      await openAt(page, year(2012))
      const keep = (await keepButton(page).boundingBox())!
      expect(keep.height).toBeGreaterThanOrEqual(44)
      const field = (await keepRow(page).getByRole('textbox').boundingBox())!
      const send = (await keepRow(page).getByRole('button', { name: 'Add comment' }).boundingBox())!
      const apart = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
      expect(apart(keep, field)).toBe(true)
      expect(apart(keep, send)).toBe(true)
      const whatIf = (await page.getByRole('button', { name: 'What if?' }).boundingBox())!
      expect(whatIf.height).toBeGreaterThanOrEqual(44)
      expect(apart(keep, whatIf)).toBe(true)
      for (const other of [field, send]) expect(apart(whatIf, other)).toBe(true)
      await expectNoSidewaysScroll(page)
    })

    test('the Kept scope is the last button, goes in the address, and keeps the strip, arrows, keys and count to the kept memories', async () => {
      await openAt(page, year(2012))
      const last = scopeBar(page).getByRole('button').last()
      await expect(last).toHaveText('Kept')
      await scopeButton(page, 'Kept').click()
      await expect.poll(() => scopeOf(page)).toBe('_kept')
      await chosen(page, 'Kept')
      // Four kept memories: 2012, 2014, 2016 and one of March 2043 (the stage stays on 2012, which is kept).
      await expect(stageDate(page)).toHaveText(dateOf(year(2012)))
      await expect(position(page, '1 of 4')).toBeVisible()
      await expect(dots(page)).toHaveCount(4)
      await expect.poll(() => barTotal(page)).toBe(4)
      await expect(older(page)).toBeDisabled()
      await newer(page).click()
      await expect(stageDate(page)).toHaveText(dateOf(year(2014)))
      await expect(position(page, '2 of 4')).toBeVisible()
      // The keys step through the kept ones only.
      await track(page).focus()
      await page.keyboard.press('ArrowRight')
      await expect(stageDate(page)).toHaveText(dateOf(year(2016)))
      await page.keyboard.press('ArrowRight')
      const mid = (await march())[50]!
      await expect(stageDate(page)).toHaveText(dateOf(mid.local))
      await expect(newer(page)).toBeDisabled()
      await page.keyboard.press('Home')
      await expect(stageDate(page)).toHaveText(dateOf(year(2012)))
      await page.keyboard.press('End')
      await expect(stageDate(page)).toHaveText(dateOf(mid.local))
      // A press on a dot opens that kept memory.
      await dots(page).first().click()
      await expect(stageDate(page)).toHaveText(dateOf(year(2012)))
      expect(await scopeOf(page)).toBe('_kept')
    })

    test('the Kept scope survives a reload and Back, and a year looks closer inside it', async () => {
      await openAt(page, year(2014), '?of=_kept')
      await chosen(page, 'Kept')
      await page.reload()
      await expect(stageDate(page)).toHaveText(dateOf(year(2014)))
      await chosen(page, 'Kept')
      await expect(position(page, '2 of 4')).toBeVisible()
      // Another place, then Back: the scope is still there.
      await page.getByRole('link', { name: 'Import photos', exact: true }).click()
      await expect(page).toHaveURL(/\/import$/)
      await page.goBack()
      await expect(stageDate(page)).toHaveText(dateOf(year(2014)))
      await chosen(page, 'Kept')
      expect(await scopeOf(page)).toBe('_kept')

      // Looking closer: the years of the kept memories only, each with its count of kept memories.
      await expect(labelButton(page, '2014, 1 memory')).toBeVisible()
      await expect(strip(page).getByRole('button', { name: /^2013, / })).toHaveCount(0)
      await labelButton(page, '2043, 1 memory').click()
      await expect.poll(() => levelOf(page)).toBe('2043')
      await expect(stageDate(page)).toHaveText(dateOf((await march())[50]!.local))
      await expect(position(page, '4 of 4')).toBeVisible()
      await expect(dots(page)).toHaveCount(1)
      await expect.poll(() => barTotal(page)).toBe(1)
      expect(await scopeOf(page)).toBe('_kept')
      await page.getByRole('button', { name: 'All years' }).click()
      await expect.poll(() => levelOf(page)).toBeNull()
    })

    test('in a window of 900 px with many names, the Kept button is in view whole once it is chosen', async () => {
      test.skip(width < 900, 'the row is in the top line of the strip only in a wide window')
      await page.setViewportSize({ width: 900, height: 700 })
      await page.route('**/rest/v1/rpc/people_page*', (route) => route.fulfill({ json: Array.from({ length: 12 }, (_, i) => ({ id: `meyve-${i}`, name: `Meyve ${i}` })) }))
      try {
        await openAt(page, year(2014))
        await expect(scopeBar(page).getByRole('button')).toHaveCount(14)
        await scopeButton(page, 'Kept').click()
        await chosen(page, 'Kept')
        await expect(position(page, /^\d of \d$/)).toBeVisible()
        await expect.poll(async () => {
          const row = (await scopeBar(page).boundingBox())!
          const button = (await scopeButton(page, 'Kept').boundingBox())!
          return button.x + button.width - (row.x + row.width)
        // Widths are parts of a pixel and the row scrolls by whole ones.
        }).toBeLessThan(1)
      } finally {
        await page.unrouteAll({ behavior: 'wait' })
        await page.setViewportSize({ width, height })
      }
    })

    test('play walks forward through the kept memories only', async () => {
      test.setTimeout(60_000)
      await openAt(page, year(2012), '?of=_kept')
      await expect(position(page, '1 of 4')).toBeVisible()
      await page.getByRole('button', { name: 'Play' }).click()
      await expect(stageDate(page)).toHaveText(dateOf(year(2014)), { timeout: 8000 })
      await page.getByRole('button', { name: 'Play' }).click()
      await expect(page.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'false')
    })

    test('a memory that is not kept sends the stage to the nearest older kept memory, or the oldest', async () => {
      // 2015 is not kept: pressing Kept goes to the nearest older kept memory, 2014.
      await openAt(page, year(2015))
      await scopeButton(page, 'Kept').click()
      await expect(stageDate(page)).toHaveText(dateOf(year(2014)))
      expect(await scopeOf(page)).toBe('_kept')
      // The same for an address, and 2010 (older than every kept memory) opens the oldest.
      await openAt(page, year(2010), '?of=_kept').catch(() => undefined)
      await expect(stageDate(page)).toHaveText(dateOf(year(2012)))
      // The old month address stays in the scope: July 2013 opens the first kept memory from then on.
      await page.goto('/timeline/2013-07?of=_kept')
      await expect(stageDate(page)).toHaveText(dateOf(year(2014)))
      expect(await scopeOf(page)).toBe('_kept')
      // "Other years" lists the same month of the other kept memories only.
      await page.getByText('Other years').click()
      await expect(page.getByRole('link', { name: /^\d{4}$/ })).toHaveText(['2016', '2012'])
    })

    test('the header line says how many are kept, out of how many, in both languages', async ({ browser }) => {
      test.skip(width < 900, 'a narrow header has no room for the line')
      await openAt(page, year(2012), '?of=_kept')
      await expect(page.getByText('4 kept of 93 memories')).toBeVisible()
      const turkish = await windowAt(browser, link, width, height, 'tr-TR')
      await turkish.page.goto('/?of=_kept')
      await expect(turkish.page.getByText('93 anıdan 4 tanesi saklandı')).toBeVisible()
      await turkish.context.close()
      await page.goto('/')
      await expect(page.getByText(/^93 memories since /)).toBeVisible()
    })

    test('marks show where kept memories are, with dots and without, at once on keeping and on undoing', async () => {
      // A year of one memory holds a dot: keeping it fills the dot, which is named "kept".
      await openAt(page, year(2017), '?in=2017')
      await expect(dots(page)).toHaveCount(1)
      await expect(keptDots(page)).toHaveCount(0)
      { const done = await press(page)
      await expect(keptDots(page)).toHaveCount(1)
      await done }
      { const done = await press(page)
      await expect(keptDots(page)).toHaveCount(0)
      await done }
      await notKept(page)

      // All years hold 93 memories: no dots, a mark for each of the four kept memories above the bars.
      await page.getByRole('button', { name: 'All years' }).click()
      await expect.poll(() => levelOf(page)).toBeNull()
      await expect(dots(page)).toHaveCount(0)
      await expect(marks(page)).toHaveCount(4)
      // Keeping the one on show adds a mark at once, undoing it takes it away.
      { const done = await press(page)
      await expect(marks(page)).toHaveCount(5)
      await done }
      { const done = await press(page)
      await expect(marks(page)).toHaveCount(4)
      await done }
      await notKept(page)

      // The month of March 2043 holds 85: marks there too, a mark for the kept one at its date among the days.
      const all = await march()
      await page.goto(`/m/${all[10]!.key}?in=2043-03`)
      await expect(stageDate(page)).toHaveText(dateOf(all[10]!.local))
      await expect(dots(page)).toHaveCount(0)
      await expect(marks(page)).toHaveCount(1)
      await keepIt(page)
      await expect(marks(page)).toHaveCount(2)
      { const done = await press(page)
      await expect(marks(page)).toHaveCount(1)
      await done }
      // Reloaded, the marks are the saved ones.
      await page.reload()
      await expect(stageDate(page)).toHaveText(dateOf(all[10]!.local))
      await expect(marks(page)).toHaveCount(1)

      // Everyone, one person or kept: the marks are there in each scope. (Karpuz sent every photo.)
      await page.goto(`/m/${all[10]!.key}`)
      await expect(stageDate(page)).toBeVisible()
      await scopeButton(page, 'Karpuz').click()
      await expect.poll(() => scopeOf(page)).toBe('karpuz')
      await expect(marks(page)).toHaveCount(4)
    })

    test('a second person sees none of this person’s kept memories, marks, counts or scope', async ({ browser }) => {
      const other = await windowAt(browser, addPerson(fruit('Muz')), width, height)
      try {
        await openAt(other.page, year(2012), '?in=2012')
        await notKept(other.page)
        await expect(keepButton(other.page)).toHaveText('Keep')
        await expect(dots(other.page)).toHaveCount(1)
        await expect(keptDots(other.page)).toHaveCount(0)
        await other.page.getByRole('button', { name: 'All years' }).click()
        await expect(marks(other.page)).toHaveCount(0)
        // The Kept scope says nothing is kept, and changes nothing.
        await scopeButton(other.page, 'Kept').click()
        await expect(other.page.getByText(NOTHING).first()).toBeVisible()
        await chosen(other.page, 'Everyone')
        // By address: the same note, with the way out.
        await other.page.goto(`/m/${await keyAt(year(2012))}?of=_kept`)
        await expect(other.page.getByRole('heading', { name: 'Nothing kept yet' })).toBeVisible()
        await expect(other.page.getByText('The Keep button under the conversation keeps a memory.')).toBeVisible()
        await other.page.getByRole('button', { name: 'Everyone' }).click()
        await expect(stageDate(other.page)).toBeVisible()
        expect(await scopeOf(other.page)).toBeNull()
      } finally {
        await other.context.close()
      }
    })

    test('nothing kept: the Kept button says so, changes nothing and leaves the stage where it was', async ({ browser }) => {
      const fresh = await windowAt(browser, addPerson(fruit('Erik')), width, height)
      try {
        const page = fresh.page
        await openAt(page, year(2015))
        await scopeButton(page, 'Kept').click()
        // Heard by a screen reader, seen as a line.
        await expect(strip(page).getByRole('status')).toHaveText(NOTHING)
        await expect(page.getByText(NOTHING).first()).toBeVisible()
        await expect(stageDate(page)).toHaveText(dateOf(year(2015)))
        await chosen(page, 'Everyone')
        expect(await scopeOf(page)).toBeNull()
        // The next action takes it away.
        await page.keyboard.press('ArrowLeft')
        await expect(stageDate(page)).toHaveText(dateOf(year(2014)))
        await expect(page.getByText(NOTHING)).toHaveCount(0)
        // Or a few seconds.
        await scopeButton(page, 'Kept').click()
        await expect(page.getByText(NOTHING).first()).toBeVisible()
        await expect(page.getByText(NOTHING)).toHaveCount(0, { timeout: 8000 })
        await chosen(page, 'Everyone')
      } finally {
        await fresh.context.close()
      }
    })

    test('Kept chosen while the first keep is still being saved waits for it and opens the Kept scope', async ({ browser }) => {
      const fresh = await windowAt(browser, addPerson(fruit('Ayva')), width, height)
      try {
        const page = fresh.page
        await openAt(page, year(2015))
        await page.route('**/rest/v1/keeps*', async (route) => { await new Promise((done) => setTimeout(done, 800)); await route.continue() })
        await keepButton(page).click()
        await kept(page)
        await scopeButton(page, 'Kept').click()
        await expect.poll(() => scopeOf(page)).toBe('_kept')
        await chosen(page, 'Kept')
        await expect(position(page, '1 of 1')).toBeVisible()
        await expect(stageDate(page)).toHaveText(dateOf(year(2015)))
        await expect(page.getByText(NOTHING)).toHaveCount(0)
      } finally {
        await fresh.context.close()
      }
    })

    test('a scope chosen while a keep is being saved shows the keep too, once it is saved', async ({ browser }) => {
      const fresh = await windowAt(browser, addPerson(fruit('Nar')), width, height)
      try {
        const page = fresh.page
        await openAt(page, year(2013), '?in=2013')
        await expect(dots(page)).toHaveCount(1)
        await scopeButton(page, 'Karpuz').click()
        await chosen(page, 'Karpuz')
        await expect(dots(page)).toHaveCount(1)
        await page.route('**/rest/v1/keeps*', async (route) => { await new Promise((done) => setTimeout(done, 800)); await route.continue() })
        const done = saved(page, 'POST')
        await keepButton(page).click()
        await expect(keptDots(page)).toHaveCount(1)
        await scopeButton(page, 'Everyone').click()
        await chosen(page, 'Everyone')
        await done
        await expect(keptDots(page)).toHaveCount(1)
      } finally {
        await fresh.context.close()
      }
    })

    test('undoing a keep inside the Kept scope leaves the memory on show, updates the counts, and a second press takes it back', async () => {
      await openAt(page, year(2014), '?of=_kept')
      await expect(position(page, '2 of 4')).toBeVisible()
      { const done = await press(page)
      await notKept(page)
      await done }
      // It stays on show; the count, the bars and the dots are of the three kept ones left.
      await expect(stageDate(page)).toHaveText(dateOf(year(2014)))
      await expect(position(page, /^\d of 3$/)).toBeVisible()
      await expect.poll(() => barTotal(page)).toBe(3)
      await expect(dots(page)).toHaveCount(3)
      // A second press takes it back.
      { const done = await press(page)
      await kept(page)
      await done }
      await expect(position(page, '2 of 4')).toBeVisible()
      await expect.poll(() => barTotal(page)).toBe(4)
      await expect(dots(page)).toHaveCount(4)
      // Let go again and move on: the next step is the next kept memory.
      { const done = await press(page)
      await notKept(page)
      await done }
      await expect(dots(page)).toHaveCount(3)
      await newer(page).click()
      await expect(stageDate(page)).toHaveText(dateOf(year(2016)))
      await expect(position(page, '2 of 3')).toBeVisible()
      // Put 2014 back for the tests after.
      await older(page).click()
      await expect(stageDate(page)).toHaveText(dateOf(year(2012)))
      await openAt(page, year(2014))
      await keepIt(page)
    })

    test('undoing the last kept memory leaves to Everyone with the same memory on show', async ({ browser }) => {
      const one = await windowAt(browser, addPerson(fruit('Elma')), width, height)
      try {
        const page = one.page
        await openAt(page, year(2013))
        await keepIt(page)
        await scopeButton(page, 'Kept').click()
        await expect.poll(() => scopeOf(page)).toBe('_kept')
        await expect(position(page, '1 of 1')).toBeVisible()
        { const done = await press(page)
        await expect.poll(() => scopeOf(page)).toBeNull()
        await done }
        await chosen(page, 'Everyone')
        await expect(stageDate(page)).toHaveText(dateOf(year(2013)))
        await notKept(page)
        await expect(position(page, '4 of 93')).toBeVisible()
      } finally {
        await one.context.close()
      }
    })

    test('nothing kept for one person shows for the next on the same browser after signing out and in', async ({ browser }) => {
      const next = addPerson(fruit('Armut'))
      const shared = await windowAt(browser, link, width, height)
      try {
        const page = shared.page
        await openAt(page, year(2012))
        await kept(page)
        // This person looks at the Kept scope and the marks of all years, so it is all in the page's memory.
        await scopeButton(page, 'Kept').click()
        await expect(position(page, '1 of 4')).toBeVisible()
        await scopeButton(page, 'Everyone').click()
        await expect(marks(page)).toHaveCount(4)
        // Out, and in as another person, without the page being loaded again.
        await menu(page).click()
        await page.getByRole('button', { name: 'Sign out on this device' }).click()
        await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
        await page.evaluate((hash) => { location.hash = hash }, new URL(next).hash)
        await expect(stageDate(page)).toBeVisible()
        await expect(keepButton(page)).toBeVisible()
        await notKept(page)
        await expect(marks(page)).toHaveCount(0)
        await scopeButton(page, 'Kept').click()
        await expect(page.getByText(NOTHING).first()).toBeVisible()
        await chosen(page, 'Everyone')
      } finally {
        await shared.context.close()
      }
    })
  })
}

test.describe('Keep in Turkish', () => {
  test.describe.configure({ mode: 'serial' })
  test('every new label is Turkish', async ({ browser }) => {
    const { context, page } = await windowAt(browser, addPerson(fruit('Kiraz')), 1440, 900, 'tr-TR')
    try {
      await openAt(page, year(2016), '', 'tr-TR')
      await expect(keepButton(page)).toHaveText('Sakla')
      // The longer Turkish words do not part Keep from What if: the two are on one line.
      expect((await keepButton(page).boundingBox())!.y).toBe((await page.getByRole('button', { name: 'Ya öyle olsaydı?' }).boundingBox())!.y)
      { const done = await press(page)
      await expect(keepButton(page)).toHaveText('Saklandı')
      await done }
      await expect(scopeBar(page).getByRole('button').last()).toHaveText('Saklananlar')
      // The dot of a year looking closer is named "saklandı".
      await page.getByRole('button', { name: /^2016, 1 anı/ }).click()
      await expect(keptDots(page)).toHaveCount(1)
      await expect(keptDots(page)).toHaveAccessibleName(/, saklandı$/)
      await page.getByRole('button', { name: 'Tüm yıllar' }).click()
      await expect(page.getByText('93 anı, ')).toBeVisible()

      // The failure line.
      await page.route('**/rest/v1/keeps*', (route) => route.fulfill({ status: 500, json: { message: 'no' } }))
      { const done = await press(page)
      await expect(page.getByRole('alert').filter({ hasText: 'Saklama kaydedilemedi. Tekrar dene.' })).toBeVisible()
      await done }
      await expect(keepButton(page)).toHaveText('Saklandı')
      await page.unroute('**/rest/v1/keeps*')

      // The Kept scope, its header line and its empty note.
      await page.getByRole('button', { name: 'Saklananlar' }).click()
      await expect.poll(() => scopeOf(page)).toBe('_kept')
      await expect(page.getByText('93 anıdan 1 tanesi saklandı')).toBeVisible()
      { const done = await press(page)
      await expect.poll(() => scopeOf(page)).toBeNull()
      await done }
      await page.getByRole('button', { name: 'Saklananlar' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'Henüz saklanan anı yok. Konuşmanın altındaki Sakla düğmesi bir anıyı saklar.' })).toBeVisible()
      await page.goto('/?of=_kept')
      await expect(page.getByRole('heading', { name: 'Henüz saklanan anı yok' })).toBeVisible()
      await expect(page.getByText('Konuşmanın altındaki Sakla düğmesi bir anıyı saklar.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Herkes' })).toBeVisible()
    } finally {
      await context.close()
    }
  })
})
