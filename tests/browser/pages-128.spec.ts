// Ticket 128: Who said it? and the small pages (private, bad link, failed, missing memory, loading) and the menu
// in the Graphite look, both themes, phone and desktop; and the way from a result of the game to the stage and back.
import { type Browser, type BrowserContext, type Locator, type Page, expect, test } from '@playwright/test'
import { author, configureRound, options } from './quote-round.ts'
import { addPerson, appUrl, expectNoSidewaysScroll, fruit, stageDate } from './support.ts'

test.describe.configure({ mode: 'serial' })

const quotes = ['Mango lantern', 'Quince harbor', 'Fig carousel']
let round: Awaited<ReturnType<typeof configureRound>>
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  round = await configureRound(page, quotes, 2000)
  await page.close()
})

const sizes = [['phone', 390, 844], ['desktop', 1440, 900]] as const
const schemes = ['dark', 'light'] as const
const conversation = (page: Page) => page.getByRole('region', { name: /^(Conversation|Konuşma)$/ })

async function windowAt(browser: Browser, width: number, height: number, options: { scheme?: 'dark' | 'light'; locale?: string; signedIn?: boolean } = {}) {
  const { scheme = 'dark', locale = 'en-US', signedIn = true } = options
  const context = await browser.newContext({ viewport: { width, height }, baseURL: appUrl, locale, colorScheme: scheme })
  const page = await context.newPage()
  if (signedIn) {
    await page.goto(addPerson(fruit('Armut')))
    await expect(stageDate(page)).toBeVisible()
  }
  return { context, page }
}

// The Graphite values of this page, read from the page itself: each token as the colour the browser computes for it.
async function graphite(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement('i')
    document.body.append(probe)
    const read = (name: string) => {
      probe.style.color = `var(${name})`
      return getComputedStyle(probe).color
    }
    const colours = ['--bg', '--s1', '--s2', '--s3', '--s4', '--text', '--mut', '--soft', '--accent', '--mark'].map(read)
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font').trim()
    const old = ['--surface', '--ink', '--muted', '--line', '--tint', '--stage', '--ui', '--graphite-bg', '--serif'].filter((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() !== '')
    probe.remove()
    return { colours, font, old }
  })
}

// Every element on the page, as computed: Inter, text in a Graphite colour, a background that is a Graphite surface or none.
// `inside` narrows it to one part of the page (the menu: the stage behind it is not the menu's).
async function expectGraphite(page: Page, what: string, inside = 'body') {
  const { colours, font, old } = await graphite(page)
  expect(font, what).toMatch(/^'Inter'/)
  expect(old, `${what}: old tokens left`).toEqual([])
  const found = await page.evaluate((root) => [...document.querySelectorAll(`${root}, ${root} *:not(svg *)`)].map((element) => {
    const style = getComputedStyle(element)
    return { tag: element.tagName.toLowerCase() + (element.className && typeof element.className === 'string' ? `.${element.className}` : ''), family: style.fontFamily, color: style.color, background: style.backgroundColor }
  }), inside)
  expect(found.length, what).toBeGreaterThan(2)
  for (const { tag, family, color, background } of found) {
    expect(family, `${what}: ${tag} font`).toMatch(/^Inter/)
    expect(colours, `${what}: ${tag} colour`).toContain(color)
    if (background !== 'rgba(0, 0, 0, 0)') expect(colours, `${what}: ${tag} background`).toContain(background)
  }
  // The page itself is the Graphite page colour.
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), what).toBe(colours[0])
}

// One part's colour or background is exactly the named token, not just any Graphite colour.
async function expectToken(target: Locator, property: 'color' | 'backgroundColor', token: string) {
  const [seen, wanted] = await target.first().evaluate((element, [property, token]) => {
    const probe = document.createElement('i')
    document.body.append(probe)
    probe.style.color = `var(${token})`
    const wanted = getComputedStyle(probe).color
    probe.remove()
    return [getComputedStyle(element)[property as 'color'], wanted]
  }, [property, token] as const)
  expect(seen, `${property} is ${token}`).toBe(wanted)
}
// The card of a small page: a panel with the heading in the text colour and the sentence under it muted.
async function expectCard(page: Page) {
  await expectToken(page.locator('.notice > div'), 'backgroundColor', '--s2')
  await expectToken(page.getByRole('heading', { level: 1 }), 'color', '--text')
  await expectToken(page.locator('.notice h1 + p'), 'color', '--mut')
}

const phone = (width: number) => width < 900

// A button or a link a finger presses is at least 44 px high on a phone.
async function expectTargets(page: Page, what: string) {
  for (const target of await page.locator(what.endsWith('menu') ? '[role="dialog"] button' : 'main :is(button, a)').all()) {
    if (!(await target.isVisible())) continue
    expect((await target.boundingBox())!.height, `${what}: ${await target.textContent()}`).toBeGreaterThanOrEqual(43.5)
  }
}

for (const [where, width, height] of sizes) {
  for (const scheme of schemes) {
    test(`every page uses the Graphite colours and Inter: ${where} ${scheme}`, async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height, { scheme })
      const sees = async (what: string) => {
        await expectGraphite(page, `${where} ${scheme} ${what}`, what === 'menu' ? '[role="dialog"]' : 'body')
        if (phone(width)) await expectTargets(page, `${where} ${what}`)
        await expectNoSidewaysScroll(page)
      }
      // The game: a question, the reveal, the score and the unavailable state.
      await page.goto(round.link)
      await expect(page.getByRole('blockquote')).toHaveText(quotes[0]!)
      await sees('game question')
      await expectToken(page.getByRole('blockquote'), 'backgroundColor', '--s2')
      await expectToken(page.getByRole('button', { name: 'Karpuz', exact: true }), 'backgroundColor', '--s3')
      await expectToken(page.getByRole('button', { name: 'Karpuz', exact: true }), 'color', '--text')
      await page.getByRole('button', { name: 'Karpuz', exact: true }).click()
      await expect(page.getByRole('status')).toHaveText('Limon wrote this. You guessed Karpuz.')
      await sees('game reveal')
      await expectToken(page.getByRole('status'), 'color', '--text')
      await expectToken(page.getByRole('link', { name: 'Open memory' }), 'backgroundColor', '--s3')
      for (const quote of quotes) {
        await expect(page.getByRole('blockquote')).toHaveText(quote)
        if (quote !== quotes[0]) await page.getByRole('button', { name: author, exact: true }).click()
        await page.getByRole('button', { name: 'Continue' }).click()
      }
      await expect(page.getByRole('status')).toHaveText('Correct guesses: 2 / 3')
      await sees('game score')
      await page.route('**/rpc/quote_questions', (route) => route.fulfill({ json: { questions: [] } }))
      await page.goto(round.link)
      await expect(page.getByText('This game is no longer available.')).toBeVisible()
      await sees('game unavailable')
      await page.unroute('**/rpc/quote_questions')

      // The missing memory and the menu.
      await page.goto('/m/no-such-memory')
      await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
      await sees('missing memory')
      await expectCard(page)
      await page.goto('/')
      await expect(stageDate(page)).toBeVisible()
      await page.getByRole('button', { name: /^Menu/ }).click()
      await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
      await sees('menu')
      await expectToken(page.getByRole('dialog', { name: 'Menu' }), 'backgroundColor', '--s1')
      await page.keyboard.press('Escape')

      // The loading state: the answer about the person is held back.
      await page.route('**/rest/v1/rpc/current_person', () => undefined)
      await page.goto('/')
      await expect(page.locator('main[aria-busy="true"]')).toBeAttached()
      await sees('loading')
      await context.close()

      // The private page, the bad link and the failed page of a visitor without a link.
      const visitor = await windowAt(browser, width, height, { scheme, signedIn: false })
      await visitor.page.goto('/')
      await expect(visitor.page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
      await expectGraphite(visitor.page, `${where} ${scheme} private`)
      await expectCard(visitor.page)
      await visitor.page.goto(`/#k=${'0'.repeat(16)}.${'0'.repeat(64)}`)
      await expect(visitor.page.getByRole('heading', { name: 'This link does not work' })).toBeVisible()
      await expectGraphite(visitor.page, `${where} ${scheme} bad link`)
      await expectCard(visitor.page)
      await visitor.page.route('**/auth/v1/token*', (route) => route.abort('connectionfailed'))
      await visitor.page.goto(`/#k=${'1'.repeat(16)}.${'1'.repeat(64)}`)
      await expect(visitor.page.getByRole('heading', { name: 'Could not load' })).toBeVisible()
      await expectGraphite(visitor.page, `${where} ${scheme} failed`)
      await expectCard(visitor.page)
      if (phone(width)) await expectTargets(visitor.page, `${where} failed`)
      await visitor.context.close()
    })
  }
}

// The game and a small page keep inside their column at the widths a window can have, in both languages, with nothing cut off.
async function expectInside(page: Page, what: string) {
  await expectNoSidewaysScroll(page)
  const outside = await page.evaluate(() => [...document.querySelectorAll('.qg > *, .notice > div, .notice > div > *')].filter((element) => {
    const box = element.getBoundingClientRect()
    return box.left < -0.5 || box.right > window.innerWidth + 0.5 || element.scrollWidth > element.clientWidth + 1
  }).map((element) => element.tagName + ' ' + element.className))
  expect(outside, what).toEqual([])
}

for (const [locale, name, question, notice] of [['en-US', 'English', 'Who said it?', 'Ezeli is private'], ['tr-TR', 'Turkish', 'Kim söyledi?', 'Ezeli özel']] as const) {
  test(`the game and a small page stay inside their column at 1440, 1180, 900, 390 and 320 px in ${name}`, async ({ browser }) => {
    for (const width of [1440, 1180, 900, 390, 320]) {
      const { context, page } = await windowAt(browser, width, 800, { locale })
      await page.goto(round.link)
      await expect(page.getByRole('heading', { name: question })).toBeVisible()
      await expect(page.getByRole('blockquote')).toHaveText(quotes[0]!)
      await expectInside(page, `${width} game question`)
      await page.getByRole('button', { name: 'Karpuz', exact: true }).click()
      await expect(page.getByRole('status')).toBeVisible()
      await expectInside(page, `${width} game reveal`)
      await context.close()
      const visitor = await windowAt(browser, width, 800, { locale, signedIn: false })
      await visitor.page.goto('/')
      await expect(visitor.page.getByRole('heading', { name: notice })).toBeVisible()
      await expectInside(visitor.page, `${width} private`)
      await visitor.page.goto(`/#k=${'0'.repeat(16)}.${'0'.repeat(64)}`)
      await expect(visitor.page.getByRole('heading', { name: locale === 'en-US' ? 'This link does not work' : 'Bu bağlantı çalışmıyor' })).toBeVisible()
      await expectInside(visitor.page, `${width} bad link`)
      await visitor.context.close()
    }
  })
}

test('the game page is a column of reading width, centred, with the choices as large buttons', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 1440, 900)
  await page.goto(round.link)
  await expect(page.getByRole('blockquote')).toBeVisible()
  const column = (await page.locator('.qg').boundingBox())!
  expect(column.width).toBeLessThanOrEqual(560)
  expect(Math.abs(column.x + column.width / 2 - 720)).toBeLessThan(2)
  for (const name of options) expect((await page.getByRole('button', { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(48)
  await context.close()
})

test('the unavailable state and the guess-once rule work as before', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 390, 844)
  await page.route('**/rpc/quote_questions', (route) => route.fulfill({ json: { questions: [] } }))
  await page.goto(round.link)
  await expect(page.getByRole('status')).toHaveText('This game is no longer available.')
  await expect(page.getByRole('blockquote')).toHaveCount(0)
  await page.unroute('**/rpc/quote_questions')
  await page.goto(round.link)
  await page.getByRole('button', { name: 'Karpuz', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Limon wrote this. You guessed Karpuz.')
  await expect(page.getByRole('button', { name: 'Karpuz', exact: true })).toHaveCount(0)
  await context.close()
})

// A result of the finished game opens its memory at that line; the stage shows the way back, and going back is the same score, not a new game.
async function finish(page: Page) {
  await page.goto(round.link)
  for (const quote of quotes) {
    await expect(page.getByRole('blockquote')).toHaveText(quote)
    await page.getByRole('button', { name: author, exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
  }
  await expect(page.getByRole('status')).toHaveText('Correct guesses: 3 / 3')
}

for (const [where, width, height] of sizes) {
  test(`a result lands on the stage at its line, shows the way back and returns to the same score without replaying: ${where}`, async ({ browser }) => {
    const { context, page } = await windowAt(browser, width, height)
    await finish(page)
    let asked = 0
    await page.route('**/rpc/quote_questions', (route) => { asked += 1; return route.continue() })
    await page.getByRole('link', { name: quotes[1]! }).click()
    await expect.poll(() => new URL(page.url()).pathname).toBe(round.sources[1]!.address)
    await expect(conversation(page).getByText(quotes[1]!, { exact: true })).toBeInViewport()
    const back = page.getByRole('button', { name: /Who said it\?/ })
    await expect(back).toBeVisible()
    expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
    await back.click()
    await expect.poll(() => new URL(page.url()).pathname).toBe('/who-said-it')
    await expect(page.getByRole('status')).toHaveText('Correct guesses: 3 / 3')
    // The same point: the score, with every result, and no question asked again.
    await expect(page.getByRole('blockquote')).toHaveCount(0)
    await expect(page.getByRole('button', { name: author, exact: true })).toHaveCount(0)
    for (const quote of quotes) await expect(page.getByRole('link', { name: quote })).toBeVisible()
    expect(asked).toBe(1)
    // The browser's Back does the same, and Forward goes to the line again.
    await page.getByRole('link', { name: quotes[2]! }).click()
    await expect(conversation(page).getByText(quotes[2]!, { exact: true })).toBeInViewport()
    await page.goBack()
    await expect(page.getByRole('status')).toHaveText('Correct guesses: 3 / 3')
    await page.goForward()
    await expect(conversation(page).getByText(quotes[2]!, { exact: true })).toBeInViewport()
    await context.close()
  })
}

test('the way back reads in Turkish too', async ({ browser }) => {
  const { context, page } = await windowAt(browser, 390, 844, { locale: 'tr-TR' })
  await page.goto(round.link)
  await page.getByRole('button', { name: 'Karpuz', exact: true }).click()
  await page.getByRole('link', { name: 'Anıyı aç' }).click()
  await expect(page.getByRole('button', { name: /Kim söyledi\?/ })).toBeVisible()
  await context.close()
})

test('the menu keeps its content: the name, the owner mark, the language switch and sign-out', async ({ browser }) => {
  const owner = fruit('Erik')
  const context: BrowserContext = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: appUrl, locale: 'en-US' })
  const page = await context.newPage()
  await page.goto(addPerson(owner, { owner: true }))
  await page.getByRole('button', { name: /^Menu/ }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await expect(menu.getByText('Signed in as')).toBeVisible()
  await expect(menu.getByText(owner)).toBeVisible()
  await expect(menu.getByText('Owner', { exact: true })).toBeVisible()
  await expect(menu.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  await expect(menu.getByRole('button', { name: 'Türkçe' })).toHaveAttribute('aria-pressed', 'false')
  await menu.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
  await context.close()
})

// The pictures for the pull request, on the made-up chats: EVIDENCE=1 pnpm exec playwright test pages-128 -g pictures
// writes docs/evidence/pages-128-*.png.
for (const [where, width, height] of sizes) {
  for (const scheme of schemes) {
    test(`pictures: ${where} ${scheme}`, async ({ browser }) => {
      test.skip(!process.env.EVIDENCE, 'only when the pictures are made')
      const shot = (name: string, target: Page) => target.screenshot({ path: `docs/evidence/pages-128-${name}-${where}-${scheme}.png` })
      const { context, page } = await windowAt(browser, width, height, { scheme })
      await page.goto(round.link)
      await expect(page.getByRole('blockquote')).toHaveText(quotes[0]!)
      await page.getByRole('button', { name: 'Karpuz', exact: true }).click()
      await expect(page.getByRole('status')).toBeVisible()
      await shot('game', page)
      await page.getByRole('link', { name: 'Open memory' }).click()
      await expect(conversation(page).getByText(quotes[0]!, { exact: true })).toBeInViewport()
      await expect(page.getByRole('button', { name: /Who said it\?/ })).toBeVisible()
      await page.waitForTimeout(700)
      await shot('result', page)
      await page.goto('/m/no-such-memory')
      await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
      await page.waitForTimeout(300)
      await shot('missing', page)
      await page.goto('/')
      await expect(stageDate(page)).toBeVisible()
      await page.getByRole('button', { name: /^Menu/ }).click()
      await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
      await page.waitForTimeout(400)
      await shot('menu', page)
      await context.close()
      const visitor = await windowAt(browser, width, height, { scheme, signedIn: false })
      await visitor.page.goto('/')
      await expect(visitor.page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
      await visitor.page.waitForTimeout(300)
      await shot('private', visitor.page)
      await visitor.context.close()
    })
  }
}
