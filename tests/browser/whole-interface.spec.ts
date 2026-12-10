// The whole interface as one thing. PARTS is the one list of what a friend can see: the stage, its scope,
// every popup and overlay, the game page and the small pages. Two tests walk it, in every width a window
// can have and in both themes: one finds no sideways scroll anywhere, the other, with the device set to less
// motion, finds nothing animating anywhere. A part that is in the list but cannot be reached fails the walk.
// The walk reads a chat of its own (whole-interface.setup.ts: three Julys, a made-up line to search for).
import { createClient } from '@supabase/supabase-js'
import { type Browser, type Page, expect, test } from '@playwright/test'
import { localStack } from '../stack.ts'
import { addPerson, appUrl, dots, expectNoSidewaysScroll, fruit, jumpBox, jumpButton, jumpField, jumpLines, openPlaces, openWide, placesBox, preview, scopeButton, stageDate, stagePhoto } from './support.ts'

const stack = localStack()
const owner = createClient(stack.apiUrl, stack.secretKey, { auth: { persistSession: false } })
// The keys of the three memories of the walk's chat, oldest first (July 2019, 2020, 2021).
let keys: string[] = []
test.beforeAll(async () => {
  const rows = (await owner.from('memories').select('key, at, chats!inner(name)').eq('chats.name', 'Gün Dönümü').order('at')).data!
  keys = rows.map((row) => row.key as string)
  expect(keys).toHaveLength(3)
})

const WIDTHS = [390, 900, 1440, 1920]
const THEMES = ['dark', 'light'] as const
// The page colour of each theme (the token --bg), so a theme that did not apply is found.
const PAGE = { dark: 'rgb(8, 9, 10)', light: 'rgb(247, 248, 248)' }

// The comment of the part that asks before deleting: its own words each time, as two walks run at once.
let note = ''
const TIMELINE = /\/rest\/v1\/(rpc\/)?timeline/
const NOTHING_KEPT = 'Nothing kept yet. The Keep button under the conversation keeps a memory.'
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
const gone = async (page: Page, name: string) => { await page.keyboard.press('Escape'); await expect(dialog(page, name)).toHaveCount(0) }

type Part = { name: string; show: (page: Page) => Promise<void>; hide?: (page: Page) => Promise<void> }

// The game is answered with a made-up round, so the walk needs no chat of its own.
const round = [{ play: 'p1', id: 'm1', quote: 'Mango lantern', memory: 'nowhere', author: 'a', choices: [{ id: 'a', name: 'Limon' }, { id: 'b', name: 'Karpuz' }, { id: 'c', name: 'Fıstık' }] }]

// What a signed-in friend sees, in the order of the walk. Each part shows itself and waits for its content.
const PARTS: Part[] = [
  { name: 'stage', show: async (page) => { await page.goto('/'); await expect(stageDate(page)).toBeVisible(); await expect(page.getByRole('region', { name: 'Conversation' })).toBeVisible() } },
  { name: 'person scope', show: async (page) => { await page.goto('/?of=limon'); await expect(page.getByRole('button', { name: 'Limon', exact: true })).toHaveAttribute('aria-pressed', 'true'); await expect(stageDate(page)).toBeVisible() } },
  { name: 'Ask Ezeli', show: async (page) => { await page.goto('/'); await expect(stageDate(page)).toBeVisible(); await page.getByRole('button', { name: 'Ask Ezeli' }).click(); await expect(dialog(page, 'Ask Ezeli')).toBeVisible() }, hide: (page) => gone(page, 'Ask Ezeli') },
  { name: 'jump box', show: async (page) => { await jumpButton(page).click(); await expect(jumpBox(page)).toBeVisible() }, hide: (page) => gone(page, 'Jump to…') },
  { name: 'Places', show: async (page) => { await openPlaces(page); await expect(placesBox(page).getByText(/located photos?$/)).toBeVisible() }, hide: (page) => gone(page, 'Places') },
  { name: 'Add memory', show: async (page) => { await page.getByRole('button', { name: 'Add memory' }).click(); await expect(dialog(page, 'Add memory')).toBeVisible() }, hide: (page) => gone(page, 'Add memory') },
  { name: 'full-screen photo', show: async (page) => { await stagePhoto(page).click(); await expect(dialog(page, 'Photo')).toBeVisible() }, hide: (page) => gone(page, 'Photo') },
  { name: 'menu', show: async (page) => { await page.getByRole('button', { name: /^Menu/ }).click(); await expect(dialog(page, 'Menu')).toBeVisible() }, hide: (page) => gone(page, 'Menu') },
  { name: 'other years', show: async (page) => { await page.goto(`/m/${keys[2]}`); await expect(stageDate(page)).toBeVisible(); await page.getByText('Other years', { exact: true }).click(); await expect(page.getByRole('link', { name: /^\d{4}$/ }).first()).toBeVisible() } },
  { name: 'dot preview', show: async (page) => { await page.goto(`/m/${keys[2]}?in=2021-07`); await expect(dots(page).first()).toBeVisible(); await dots(page).first().hover(); await expect(preview(page)).toBeVisible() } },
  { name: 'nothing kept line', show: async (page) => { await page.goto('/'); await expect(stageDate(page)).toBeVisible(); await scopeButton(page, 'Kept').click(); await expect(page.getByText(NOTHING_KEPT).first()).toBeVisible() } },
  { name: 'empty note', show: async (page) => { await page.route(TIMELINE, (route) => route.fulfill({ json: [] })); await page.goto('/'); await expect(page.getByRole('heading', { name: 'No memories yet' })).toBeVisible() }, hide: (page) => page.unroute(TIMELINE) },
  { name: 'person missing page', show: async (page) => { await page.goto('/p/nobody'); await expect(page.getByRole('heading', { name: 'This person is not here' })).toBeVisible() } },
  { name: 'signed-in failed page', show: async (page) => { await page.route(TIMELINE, (route) => route.fulfill({ status: 400, json: { message: 'no' } })); await page.goto('/'); await expect(page.getByRole('heading', { name: 'Could not load' })).toBeVisible() }, hide: (page) => page.unroute(TIMELINE) },
  { name: 'Ask Ezeli with an answer', show: async (page) => { await page.route('**/functions/v1/archive-assistant**', (route) => route.fulfill({ json: { answer: 'Kayısı toplandı, reçel kaynadı.', sourceMemoryKeys: keys } })); await page.goto(`/m/${keys[2]}`); await expect(stageDate(page)).toBeVisible(); await page.getByRole('button', { name: 'Ask Ezeli' }).click(); const box = dialog(page, 'Ask Ezeli'); await box.getByLabel('Ask about your memories').fill('Kayısıyı ne zaman topladık?'); await box.getByRole('button', { name: 'Ask', exact: true }).click(); await expect(box.getByRole('list', { name: 'Sources' }).getByRole('link')).toHaveCount(3) }, hide: async (page) => { await gone(page, 'Ask Ezeli'); await page.unroute('**/functions/v1/archive-assistant**') } },
  { name: 'jump box with results', show: async (page) => { await page.goto('/'); await expect(stageDate(page)).toBeVisible(); await jumpButton(page).click(); await jumpField(page).fill('kayısı'); await jumpField(page).press('Enter'); await expect(jumpLines(page).filter({ hasText: 'bahçesinde' })).toBeVisible() }, hide: (page) => gone(page, 'Jump to…') },
  { name: 'comment delete question', show: async (page) => { await page.goto(`/m/${keys[1]}`); await expect(stageDate(page)).toBeVisible(); note = `silinecek not ${crypto.randomUUID()}`; await page.getByRole('textbox').fill(note); await page.getByRole('button', { name: 'Add comment' }).click(); const mine = page.getByRole('article').filter({ hasText: note }); await mine.getByRole('button', { name: 'Delete' }).click(); await expect(mine.getByText('Delete this comment?')).toBeVisible() }, hide: async (page) => { await page.getByRole('button', { name: 'Yes, delete' }).click(); await expect(page.getByRole('article').filter({ hasText: note })).toHaveCount(0) } },
  { name: 'game page', show: async (page) => { await page.route('**/rpc/quote_questions', (route) => route.fulfill({ json: { questions: round } })); await page.goto('/who-said-it'); await expect(page.getByRole('blockquote')).toHaveText('Mango lantern') } },
  { name: 'missing memory page', show: async (page) => { await page.goto(`/m/${'0'.repeat(32)}`); await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible() } },
]
// What someone without a working link sees.
const VISITOR_PARTS: Part[] = [
  { name: 'private page', show: async (page) => { await page.goto('/'); await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible() } },
  { name: 'bad link page', show: async (page) => { await page.goto(`/#k=${'0'.repeat(16)}.${'0'.repeat(64)}`); await expect(page.getByRole('heading', { name: 'This link does not work' })).toBeVisible() } },
  { name: 'failed page', show: async (page) => { await page.route('**/auth/v1/token*', (route) => route.abort('connectionfailed')); await page.goto(`/#k=${'1'.repeat(16)}.${'1'.repeat(64)}`); await expect(page.getByRole('heading', { name: 'Could not load' })).toBeVisible() } },
]

async function expectFits(page: Page, what: string) {
  await expectNoSidewaysScroll(page)
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), `${what}: the theme`).toBe(PAGE[what.endsWith('light') ? 'light' : 'dark'])
}

// No animation or transition is running, and none is set on any element or on its two pseudo elements.
async function expectStill(page: Page, what: string) {
  const moving = await page.evaluate(() => {
    const running = document.getAnimations().map((animation) => `running ${(animation.effect as KeyframeEffect | null)?.target?.tagName}`)
    const set = [...document.querySelectorAll('*')].flatMap((element) => [null, '::before', '::after'].flatMap((pseudo) => {
      const style = getComputedStyle(element, pseudo)
      const named = style.animationName.split(',').map((name) => name.trim()).filter((name) => name && name !== 'none')
      const timed = style.transitionDuration.split(',').some((seconds) => parseFloat(seconds) > 0)
      return [...named.map((name) => `animation ${name} on ${element.tagName}`), ...(timed ? [`transition on ${element.tagName}${pseudo ?? ''}`] : [])]
    }))
    return [...running, ...set]
  })
  expect(moving, what).toEqual([])
}

async function expectThemedAndStill(page: Page, what: string) {
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), `${what}: the theme`).toBe(PAGE[what.endsWith('light') ? 'light' : 'dark'])
  await expectStill(page, what)
}

// Walks every part at one width in one theme and returns the names of the parts it reached.
async function walk(browser: Browser, width: number, theme: 'dark' | 'light', motion: 'no-preference' | 'reduce', check: (page: Page, what: string) => Promise<void>) {
  const visited: string[] = []
  const options = { viewport: { width, height: 900 }, baseURL: appUrl, locale: 'en-US', colorScheme: theme, reducedMotion: motion } as const
  const friend = await browser.newContext(options)
  const page = await friend.newPage()
  await page.goto(addPerson(fruit('Karpuz')))
  await expect(stageDate(page)).toBeVisible()
  for (const part of PARTS) {
    await part.show(page)
    await check(page, `${part.name} at ${width} in ${theme}`)
    visited.push(part.name)
    await part.hide?.(page)
  }
  await friend.close()
  for (const part of VISITOR_PARTS) {
    const visitor = await browser.newContext(options)
    const lone = await visitor.newPage()
    await part.show(lone)
    await check(lone, `${part.name} at ${width} in ${theme}`)
    visited.push(part.name)
    await visitor.close()
  }
  return visited
}

for (const [title, motion, check] of [
  ['no part of the interface scrolls sideways at 390, 900, 1440 and 1920 px, in both themes', 'no-preference', expectFits],
  ['with the device set to less motion nothing animates in any part, at every width and in both themes', 'reduce', expectThemedAndStill],
] as const) {
  test(title, async ({ browser }) => {
    test.setTimeout(600_000)
    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        expect(await walk(browser, width, theme, motion, check), `${width} in ${theme}`).toEqual([...PARTS, ...VISITOR_PARTS].map((part) => part.name))
      }
    }
  })
}

// The narrowest phone: the header's last entry is whole, and the year labels under the strip (the archive spans
// many years by now) never touch.
test.describe('at 320 px', () => {
  for (const [locale, menuWord] of [['en-US', 'Menu'], ['tr-TR', 'Menü']] as const) {
    test(`in ${locale}: the last entry is whole and the year labels do not touch`, async ({ browser }) => {
      const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width: 320, locale })
      await expect(stageDate(page)).toBeVisible()
      await expect(page.getByRole('banner').getByRole('button', { name: new RegExp(`^${menuWord}`) })).toBeVisible()
      const right = await page.evaluate(() => [...document.querySelectorAll('header nav a, header nav button')].filter((each) => (each as HTMLElement).offsetParent !== null).map((each) => each.getBoundingClientRect().right))
      expect(Math.max(...right)).toBeLessThanOrEqual(320 - 8)
      await expectNoSidewaysScroll(page)
      await expect(page.locator('.ts-labels span').first()).toBeVisible()
      // The words of the labels that are shown, from left to right, each clear of the one before.
      const readWords = () => page.locator('.ts-labels').evaluate((box) => {
        const out: { left: number; right: number }[] = []
        for (const label of box.querySelectorAll('span')) {
          if (getComputedStyle(label).visibility === 'hidden' || !(label.textContent ?? '').trim()) continue
          const range = document.createRange()
          range.selectNodeContents(label)
          const rect = range.getBoundingClientRect()
          out.push({ left: rect.left, right: rect.right })
        }
        return out
      })
      await expect.poll(async () => (await readWords()).length).toBeGreaterThan(1)
      const words = await readWords()
      for (let i = 1; i < words.length; i += 1) expect(words[i]!.left - words[i - 1]!.right, `label ${i}`).toBeGreaterThanOrEqual(4)
      await context.close()
    })
  }
})
