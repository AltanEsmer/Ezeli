import { spawnSync } from 'node:child_process'
import { type Browser, type BrowserContextOptions, type Page, expect } from '@playwright/test'
import { localStack } from '../stack.ts'

const stack = localStack()

// The made-up people of the tests use fruit nicknames. Display names are unique,
// so every call gets a fresh one and tests never trip over each other.
let counter = 0
export function fruit(base: string): string {
  counter += 1
  return `${base} ${Date.now().toString(36)}${process.pid.toString(36)}${counter}`
}

// Runs the real owner command, as an owner would, with the secret key in the environment.
export function ownerCommand(args: string[], env: Record<string, string | undefined> = {}): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('node', ['cli/ezeli.ts', ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      // Playwright forces its reporter colors. Keep that setting out of CLI output assertions.
      FORCE_COLOR: undefined,
      SUPABASE_URL: stack.apiUrl,
      SUPABASE_SECRET_KEY: stack.secretKey,
      EZELI_APP_URL: stack.appUrl,
      ...env,
    },
  })
  return { status: result.status, stdout: result.stdout, stderr: result.stderr }
}

// Creates a person with the owner command and returns the personal link it printed.
export function addPerson(name: string, options: { owner?: boolean } = {}): string {
  const result = ownerCommand(['person', 'add', '--name', name, ...(options.owner ? ['--owner'] : [])])
  if (result.status !== 0) throw new Error(`person add failed: ${result.stderr}`)
  const link = result.stdout.match(/https?:\/\/\S+/)?.[0]
  if (!link) throw new Error(`person add printed no link: ${result.stdout}`)
  return link
}

// A person as the import leaves them: a row with no account and no link yet. Made directly, as the
// import would also add memories, and the sign-in tests run before the timeline's data exists.
export async function addPersonWithoutAccount(name: string): Promise<void> {
  const response = await fetch(`${stack.apiUrl}/rest/v1/people`, {
    method: 'POST',
    headers: { apikey: stack.secretKey, 'content-type': 'application/json' },
    body: JSON.stringify({ display_name: name }),
  })
  if (!response.ok) throw new Error(`could not add ${name}: ${await response.text()}`)
}

export const apiUrl = stack.apiUrl
export const publishableKey = stack.publishableKey
export const secretKey = stack.secretKey
export const appUrl = stack.appUrl

// A window of its own at PC size (1440 px by default), signed in through the personal link as the phone
// tests are. Close the context when done. `options` are the usual context options (locale, colorScheme).
export async function openWide(browser: Browser, link: string, options: BrowserContextOptions & { width?: number } = {}) {
  const { width = 1440, ...rest } = options
  const context = await browser.newContext({ viewport: { width, height: 900 }, baseURL: appUrl, locale: 'en-US', ...rest })
  const page = await context.newPage()
  await page.goto(link)
  return { context, page }
}

// The page runs off the side when it can be scrolled sideways.
export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

// A page that is not the stage (the Who said it? page, which has no link in the app): reached in the app as a link
// would, one history entry on, so that Back from it returns to the stage and one Back from the stage leaves for it.
export async function leaveStage(page: Page) {
  await page.evaluate(() => {
    history.pushState({ depth: (history.state?.depth ?? 0) + 1 }, '', '/who-said-it')
    window.dispatchEvent(new Event('ezeli:route'))
  })
  await expect(page).toHaveURL(/\/who-said-it$/)
}

// The stage, found as a friend finds it: the date is its heading, and older and newer are buttons.
export const stageDate = (page: Page) => page.getByRole('heading', { level: 1 })
// The photo on show: the first button of the figure is the photo itself, the small ones follow it.
export const stagePhoto = (page: Page) => page.getByRole('figure').getByRole('button', { name: /^(Open photo \d+|\d+\. fotoğrafı aç)$/ }).first()
export const older = (page: Page) => page.getByRole('button', { name: /^(Older memory|Daha eski anı)$/ })
export const newer = (page: Page) => page.getByRole('button', { name: /^(Newer memory|Daha yeni anı)$/ })

// The timeline strip: its track (a slider named for the screen reader), the count beside it, the bars
// (decoration with one number each, `data-count`: nothing else tells a test how tall they are) and a
// button for each year.
export const track = (page: Page) => page.getByRole('slider', { name: /^(Timeline|Zaman çizgisi)$/ })
export const strip = (page: Page) => page.getByRole('region', { name: /^(Timeline|Zaman çizgisi)$/ })
export const bars = (page: Page) => page.getByRole('img', { name: /^(Memories over time|Zamana göre anılar)$/ }).locator('i')
export const yearButton = (page: Page, year: string) => page.getByRole('button', { name: new RegExp(`^${year}, `) })
// A label button of the strip under a level: a year ("2019, 212 memories") or a month ("August 2024, 31 memories").
export const labelButton = (page: Page, name: string | RegExp) => strip(page).getByRole('button', { name })
// The way back (a `nav` with a name): its buttons are the earlier levels, its last part is plain text.
export const crumbs = (page: Page) => strip(page).getByRole('navigation', { name: /^(Timeline level|Zaman çizgisi düzeyi)$/ })
// A dot is a button named with the date (the weekday first, or last in Turkish) and the first line; no
// label button of the strip is named that way.
export const dots = (page: Page) => strip(page).getByRole('button', { name: /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), |^\d+ \S+ \d{4} (Pazartesi|Salı|Çarşamba|Perşembe|Cuma|Cumartesi|Pazar)/ })
// The preview of a dot.
export const preview = (page: Page) => page.getByRole('tooltip')
export const position = (page: Page, text: string | RegExp) => strip(page).getByText(text, { exact: typeof text === 'string' })

// The scope buttons of the strip (whose memories): Everyone, then one button for each person; the chosen one is pressed.
export const scopeBar = (page: Page) => page.getByRole('group', { name: /^(Whose memories|Kimin anıları)$/ })
export const scopeButton = (page: Page, name: string | RegExp) => scopeBar(page).getByRole('button', { name, exact: typeof name === 'string' })
// The scope in the address, as a friend's reload would keep it: poll it, never read it straight after a press.
export const scopeOf = (page: Page) => page.evaluate(() => new URLSearchParams(location.search).get('of'))

// The jump box: the header button, the dialog it opens, its field (a combobox) and its options. The lines
// and comments it found are the options of their group; a line is a link to its memory.
const jumpName = /^(Jump to…|Şuraya git…)$/
export const jumpButton = (page: Page) => page.getByRole('button', { name: jumpName })
export const jumpBox = (page: Page) => page.getByRole('dialog', { name: jumpName })
export const jumpField = (page: Page) => jumpBox(page).getByRole('combobox')
export const jumpGroup = (page: Page, name: string | RegExp) => jumpBox(page).getByRole('group', { name })
export const jumpLines = (page: Page) => jumpGroup(page, /^(Lines and comments|Satırlar ve yorumlar)$/).getByRole('option')
export async function openJump(page: Page) {
  await jumpButton(page).click()
  await expect(jumpField(page)).toBeFocused()
}
// Types words in the box and presses Enter (a short word waits for it), with the box opened if it is not.
export async function findLines(page: Page, words: string) {
  if (!(await jumpBox(page).isVisible())) await openJump(page)
  await jumpField(page).fill(words)
  await jumpField(page).press('Enter')
  await expect(jumpLines(page).first()).toBeVisible()
}
// Finds `words` on the stage's jump box and opens the first line found: the memory opens at that line.
export async function searchHere(page: Page, words: string) {
  await expect(stageDate(page)).toBeVisible()
  await findLines(page, words)
  await jumpLines(page).first().click()
  await expect(jumpBox(page)).toHaveCount(0)
}
// The address of the memory of the first line found for `words` that has `text` (a line shows who wrote it,
// the date and the words) in it.
export async function lineAddress(page: Page, words: string, text?: string | RegExp) {
  await findLines(page, words)
  return (await jumpLines(page).filter(text ? { hasText: text } : {}).first().getAttribute('href'))!
}

// Places: the small globe beside the date (a button), the full globe it opens (a dialog), and the photos at a marker.
// The small globe's name says whether it shows where the photo on show was taken.
export const placesButton = (page: Page) => page.getByRole('button', { name: /^(Open Places|Yerleri aç)/ })
export const placesBox = (page: Page) => page.getByRole('dialog', { name: /^(Places|Yerler)$/ })
export async function openPlaces(page: Page) {
  await placesButton(page).click()
  await expect(placesBox(page)).toBeVisible()
}
// The answer that holds every located photo (what Places loads; the small globe asks for one memory's).
export const allLocated = (page: Page) => page.waitForResponse((response) => response.url().includes('/rest/v1/located_photos?select=*'))

// Opens the stage on the newest memory with a fresh friend and waits until it shows.
export async function openStage(page: Page, link = addPerson(fruit('Karpuz'))) {
  await page.goto(link)
  await expect(stageDate(page)).toBeVisible()
}

// Steps to older memories until the date reads `date` (a short archive: never more than 30 steps).
export async function stepTo(page: Page, date: string | RegExp) {
  const heading = stageDate(page)
  for (let i = 0; i < 30; i += 1) {
    const now = (await heading.textContent()) ?? ''
    if (typeof date === 'string' ? now === date : date.test(now)) return
    const before = page.url()
    await older(page).click()
    // Two memories can share a date: the address changes at once, the stage says when it is done loading.
    await expect.poll(() => page.url()).not.toBe(before)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  }
  await expect(heading).toHaveText(date)
}

// Waits until everything that moves has stopped (a step slides the memory in), so a measure is of the resting
// stage. A slide cut short by the next step has stopped too.
export const settled = (page: Page) => page.evaluate(async () => { await Promise.allSettled(document.getAnimations().map((animation) => animation.finished)) })

// Keep: the button in the row of the comment field (the scope button "Kept" is in the strip, so the row
// tells them apart), and the marks the strip draws for kept memories where it draws no dots (decoration,
// `data-mark`: nothing else tells a test they are there).
export const keepRow = (page: Page) => page.getByRole('textbox', { name: /^(Add your note|Notunu ekle)$/ }).locator('xpath=..')
export const keepButton = (page: Page) => keepRow(page).getByRole('button', { name: /^(Keep|Kept|Sakla|Saklandı)$/ })
export const marks = (page: Page) => strip(page).locator('[data-mark]')
// The sources of the answer of Ask Ezeli that is on show: a ring on the strip at each date (decoration, `data-source`).
export const sourceMarks = (page: Page) => strip(page).locator('[data-source]')
// A kept memory's dot is named with the word "kept" last.
export const keptDots = (page: Page) => strip(page).getByRole('button', { name: /, (kept|saklandı)$/ })
// The bars of the strip added up: how many memories they count.
export const barTotal = (page: Page) => bars(page).evaluateAll((all) => all.reduce((n, each) => n + Number((each as HTMLElement).dataset.count), 0))
