// The addresses of the old screens and where each lands now. The list is every path the app has ever
// answered (src/route.ts and the route file of the main branch before the one-screen interface), so an
// address a friend kept in a bookmark or a message still opens something. Addresses are compared, never dates.
import { type Page, expect, test } from '@playwright/test'
import { addPerson, fruit, jumpBox, placesBox, stageDate } from './support.ts'

const where = (page: Page) => page.evaluate(() => location.pathname + location.search)
const popup = (page: Page, name: RegExp) => page.getByRole('dialog', { name })

type Landing = { old: string; lands: RegExp; shows: (page: Page) => Promise<void> }
const stage = async (page: Page) => { await expect(stageDate(page)).toBeVisible() }

const LANDINGS: Landing[] = [
  { old: '/people', lands: /^\/$/, shows: stage },
  { old: '/people/', lands: /^\/$/, shows: stage },
  { old: '/p/limon', lands: /^\/\?of=limon$/, shows: stage },
  { old: '/p/nobody', lands: /^\/\?of=nobody$/, shows: async (page) => { await expect(page.getByRole('heading', { name: 'This person is not here' })).toBeVisible() } },
  { old: '/search', lands: /^\/$/, shows: async (page) => { await expect(jumpBox(page)).toBeVisible() } },
  { old: '/globe', lands: /^\/$/, shows: async (page) => { await expect(placesBox(page)).toBeVisible() } },
  { old: '/import', lands: /^\/$/, shows: async (page) => { await expect(popup(page, /^(Add memory|Anı ekle)$/)).toBeVisible() } },
  { old: '/timeline/2023-07', lands: /^\/m\/[^/?]+\?in=2023-07$/, shows: stage },
  // A month with no memory opens the first one after it (and its month), or the newest (and its month) when none is after it.
  { old: '/timeline/1990-01', lands: /^\/m\/[^/?]+\?in=\d{4}-\d{2}$/, shows: stage },
  { old: '/timeline/9990-01', lands: /^\/m\/[^/?]+\?in=\d{4}-\d{2}$/, shows: stage },
  { old: '/timeline', lands: /^\/$/, shows: stage },
  { old: '/memories', lands: /^\/$/, shows: stage },
  { old: '/nowhere/at/all', lands: /^\/$/, shows: stage },
]

test.describe('the old addresses', () => {
  for (const { old, lands, shows } of LANDINGS) {
    test(`${old} lands where it should`, async ({ page }) => {
      await page.goto(addPerson(fruit('Karpuz')))
      await stage(page)
      await page.goto(old)
      await shows(page)
      await expect.poll(() => where(page)).toMatch(lands)
    })
  }

  test('a memory address and the game address stay what they are', async ({ page }) => {
    await page.goto(addPerson(fruit('Karpuz')))
    await stage(page)
    await page.getByRole('button', { name: /^(Older memory)$/ }).click()
    await expect.poll(() => where(page)).toMatch(/^\/m\//)
    const memory = await where(page)
    await page.goto(memory)
    await stage(page)
    await expect.poll(() => where(page)).toBe(memory)
    await page.route('**/rpc/quote_questions', (route) => route.fulfill({ json: { questions: [] } }))
    await page.goto('/who-said-it')
    await expect.poll(() => where(page)).toBe('/who-said-it')
  })

  test('Back closes a popup that an old address opened before it leaves the stage', async ({ page }) => {
    await page.goto(addPerson(fruit('Karpuz')))
    await stage(page)
    await page.getByRole('button', { name: 'Older memory' }).click()
    await expect.poll(() => where(page)).toMatch(/^\/m\//)
    const memory = await where(page)
    for (const [old, box] of [['/search', jumpBox], ['/globe', placesBox], ['/import', (p: Page) => popup(p, /^(Add memory|Anı ekle)$/)]] as const) {
      // One step on the stage, then the old address as a link would open it.
      await page.goto(old)
      await expect(box(page)).toBeVisible()
      await page.goBack()
      await expect(box(page)).toHaveCount(0)
      await stage(page)
      // The stage is still the one the friend came from, not another page.
      await expect.poll(() => new URL(page.url()).pathname).not.toBe(old)
      await page.goto(memory)
      await stage(page)
    }
  })

  test('on the stage, Back closes a popup first, and only the next Back leaves the stage', async ({ page }) => {
    await page.goto(addPerson(fruit('Karpuz')))
    await stage(page)
    await page.getByRole('button', { name: 'Older memory' }).click()
    await expect.poll(() => where(page)).toMatch(/^\/m\//)
    const memory = await where(page)
    await page.getByRole('button', { name: 'Ask Ezeli' }).click()
    await expect(popup(page, /^Ask Ezeli$/)).toBeVisible()

    await page.goBack()

    await expect(popup(page, /^Ask Ezeli$/)).toHaveCount(0)
    await expect.poll(() => where(page)).toBe(memory)
    await page.goBack()
    await expect.poll(() => where(page)).not.toBe(memory)
  })
})
