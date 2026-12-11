// Ask Ezeli (ticket 124): the popup of the archive assistant and What if, as a friend uses it, with the two
// server functions answered by fake, invented responses, on the chats of archive-ai.setup.ts; every test
// signs in a friend of its own. The marks the strip draws for the
// sources of an answer are decoration, found by `data-source` (see support.ts).
import { createClient } from '@supabase/supabase-js'
import { type Browser, type Page, type Route, expect, test } from '@playwright/test'
import { addPerson, apiUrl, appUrl, expectNoSidewaysScroll, fruit, keepButton, keptDots, leaveStage, newer, older, openWide, secretKey, sourceMarks, stageDate, stagePhoto, strip } from './support.ts'

const owner = createClient(apiUrl, secretKey, { auth: { persistSession: false } })
const NAME = /^(Ask Ezeli|Ezeli’ye sor)$/
const dialog = (page: Page) => page.getByRole('dialog', { name: NAME })
const askButton = (page: Page) => strip(page).getByRole('button', { name: NAME })
const whatIfButton = (page: Page) => page.getByRole('button', { name: /^(What if\?|Ya öyle olsaydı\?)$/ })
const tab = (page: Page, name: string) => dialog(page).getByRole('tab', { name })
const chips = (page: Page) => dialog(page).getByRole('list', { name: /^(Sources|Kaynaklar)$/ }).getByRole('link')
const ARCHIVE_LINE = 'Asking sends your question and matching archive excerpts with author names to Groq.'
const PHOTO_LINE = 'Generating sends your premise and the selected photo’s thumbnail to Groq.'
const NO_EVIDENCE = 'Arşivde bu soruyu yanıtlamaya yetecek bir kayıt bulamadım.'

let path = ''
let sources: { key: string; local: string }[] = []
let photos: { message_id: string; seq: number }[] = []

test.beforeAll(async () => {
  const chat = async (name: string) => (await owner.from('memories').select('key, photos(message_id, seq), chats!inner(name)').eq('chats.name', name)).data!
  const memory = (await chat('Ask Ezeli Piknik')).find((row) => row.photos.length > 1)!
  expect(memory).toBeDefined()
  photos = memory.photos.sort((a, b) => a.seq - b.seq)
  path = `/m/${encodeURIComponent(memory.key)}`
  // The memory itself first, then up to two of the album: the sources of the fake answers.
  const keys = [memory.key, ...(await chat('Ask Ezeli Albüm')).map((row) => row.key).slice(0, 2)]
  const rows = (await owner.from('timeline').select('key, local_at').in('key', keys)).data!
  sources = keys.map((key) => ({ key, local: rows.find((row) => row.key === key)!.local_at as string }))
  expect(sources.length).toBe(3)
})

const answer = (route: Route, keys = sources.map((source) => source.key), text = 'Tarçınlı elma çayı içtik.') => route.fulfill({ json: { answer: text, sourceMemoryKeys: keys } })
const story = (route: Route, premise?: string) => {
  const body = route.request().postDataJSON()
  return route.fulfill({ json: { photoId: body.photoId, title: 'Ya termos zamanı durdursaydı?', story: premise ? `Kurmaca hikâye: ${premise}` : 'Kurmaca piknik hikâyesi.' } })
}

// A window at a size, signed in as a new friend, on the memory with two photos.
async function windowAt(browser: Browser, width: number, height: number, locale = 'en-US', colorScheme: 'dark' | 'light' = 'dark') {
  const context = await browser.newContext({ viewport: { width, height }, baseURL: appUrl, locale, colorScheme })
  return { context, page: await context.newPage() }
}
async function open(page: Page, query = '') {
  await page.goto(addPerson(fruit('AI Reader')))
  await expect(stageDate(page)).toBeVisible()
  await page.goto(path + query)
  await expect(page.getByRole('group', { name: /^(Photos|Fotoğraflar)$/ })).toBeVisible()
}
async function ask(page: Page, question = 'Piknikte ne içtik?') {
  await dialog(page).getByLabel('Ask about your memories').fill(question)
  await dialog(page).getByRole('button', { name: 'Ask', exact: true }).click()
}

for (const [where, width, height] of [['on a phone', 390, 844], ['on a PC', 1440, 900]] as const) {
  test.describe(`Ask Ezeli ${where}`, () => {
    test('expands both tabs in a centered reader and keeps the drafts and answers', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height, 'en-US', width < 900 ? 'dark' : 'light')
      try {
        await page.route('**/functions/v1/archive-assistant**', (route) => answer(route))
        const longStory = [
          'Piknik sepetinin dibinde, termosun kapağının altında katlanmış bir harita çıktı. Hiçbirimiz onu oraya koymamıştık.',
          'Haritadaki patikanın başında eski bir çeşme vardı. Bize bir tek piknik sepetini yanımıza almamız gerektiğini söyleyen bir not bulduk.',
          'Çeşmenin yanına vardığımızda, rüzgâr bir anda durdu. O sırada gölgelerin bile yerinden kımıldamadığını fark ettik.',
          'Fıstık, termosu biraz eğip son damlayı çeşmenin mermerine döktü. Suyun içinden, yıllar önce kaybettiğimiz mavi anahtar çıktı.',
          'Anahtarı elimize alır almaz uzakta bir kuş öttü. Yapraklar yeniden hışırdamaya başladı. Haritadaki çizgiler artık denize doğru gidiyordu.',
          'Geri döndüğümüzde herkes aynı yerde oturuyordu. Sadece çay soğumuştu. Haritayı bir sonraki pikniğe kadar saklamaya karar verdik.',
        ].join('\n\n')
        await page.route('**/functions/v1/what-if**', (route) => route.fulfill({
          json: { photoId: route.request().postDataJSON().photoId, title: 'Ya termos zamanı durdursaydı?', story: longStory },
        }))
        await open(page)
        await askButton(page).click()
        await ask(page)
        await expect(chips(page)).toHaveCount(sources.length)
        const question = dialog(page).getByLabel('Ask about your memories')
        await question.fill('Peki kim getirdi?')
        const outlineFits = () => question.evaluate((field) => {
          const style = getComputedStyle(field)
          const outer = Math.max(0, parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset))
          const box = field.getBoundingClientRect()
          const panel = field.closest('[role="tabpanel"]')!.getBoundingClientRect()
          return style.outlineStyle === 'solid' && parseFloat(style.borderLeftWidth) > 0 && box.left - outer >= panel.left && box.right + outer <= panel.right
        })
        expect(await outlineFits()).toBe(true)
        const compact = (await dialog(page).boundingBox())!
        await dialog(page).getByRole('button', { name: 'Close' }).focus()
        await page.keyboard.press('Shift+Tab')
        await expect(dialog(page).getByRole('button', { name: 'Expand', exact: true })).toBeFocused()
        await page.keyboard.press('Enter')
        const collapse = dialog(page).getByRole('button', { name: 'Collapse', exact: true })
        await expect(collapse).toBeFocused()
        const reader = (await dialog(page).boundingBox())!
        expect(reader.height).toBeGreaterThan(compact.height)
        expect(Math.abs(reader.x + reader.width / 2 - width / 2)).toBeLessThan(1)
        await expect(question).toHaveValue('Peki kim getirdi?')
        await question.focus()
        expect(await outlineFits()).toBe(true)
        if (process.env.EVIDENCE === 'reader' && width > 900) await page.screenshot({ path: 'docs/evidence/reader-148-archive-desktop.png', animations: 'disabled', scale: 'css' })
        await expectNoSidewaysScroll(page)
        await tab(page, 'What if?').click()
        await dialog(page).getByRole('button', { name: 'Generate story' }).click()
        await expect(dialog(page).getByRole('heading', { name: 'Ya termos zamanı durdursaydı?' })).toBeInViewport()
        if (process.env.EVIDENCE === 'reader' && width < 900) await page.screenshot({ path: 'docs/evidence/reader-148-what-if-phone.png', animations: 'disabled', scale: 'css' })
        await collapse.click()
        await expect(dialog(page).getByRole('heading', { name: 'Ya termos zamanı durdursaydı?' })).toBeVisible()
        await tab(page, 'Ask the archive').click()
        await expect(question).toHaveValue('Peki kim getirdi?')
        await expect(chips(page)).toHaveCount(sources.length)
        await dialog(page).getByRole('button', { name: 'Expand', exact: true }).click()
        await chips(page).nth(1).click()
        await expect.poll(() => new URL(page.url()).pathname).toBe(`/m/${encodeURIComponent(sources[1]!.key)}`)
        if (width < 900) await expect(dialog(page)).toBeHidden()
        else await expect(dialog(page).getByRole('button', { name: 'Expand', exact: true })).toBeVisible()
      } finally {
        await context.close()
      }
    })

    test('the button opens a dialog that holds the focus, Escape closes it, and the focus goes back to the button', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await open(page)
        await expect(dialog(page)).toBeHidden()
        await askButton(page).click()
        await expect(dialog(page)).toBeVisible()
        await expect(askButton(page)).toHaveAttribute('aria-expanded', 'true')
        await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeFocused()
        for (let i = 0; i < 12; i += 1) {
          await page.keyboard.press(i % 2 ? 'Tab' : 'Shift+Tab')
          expect(await dialog(page).evaluate((element) => element.contains(document.activeElement))).toBe(true)
        }
        for (let i = 0; i < 12; i += 1) {
          await page.keyboard.press('Tab')
          expect(await dialog(page).evaluate((element) => element.contains(document.activeElement))).toBe(true)
        }
        // The two parts are tabs: one stop for Tab, and the arrow keys go between them.
        await tab(page, 'Ask the archive').focus()
        await page.keyboard.press('ArrowRight')
        await expect(tab(page, 'What if?')).toBeFocused()
        await expect(tab(page, 'What if?')).toHaveAttribute('aria-selected', 'true')
        await page.keyboard.press('ArrowLeft')
        await expect(tab(page, 'Ask the archive')).toBeFocused()
        await expect(tab(page, 'Ask the archive')).toHaveAttribute('aria-selected', 'true')
        await page.keyboard.press('Tab')
        await expect(tab(page, 'What if?')).not.toBeFocused()
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toBeHidden()
        await expect(askButton(page)).toBeFocused()
        // The same from What if on the stage, and closed with the button of the popup.
        await whatIfButton(page).click()
        await expect(tab(page, 'What if?')).toHaveAttribute('aria-selected', 'true')
        await dialog(page).getByRole('button', { name: 'Close' }).click()
        await expect(dialog(page)).toBeHidden()
        await expect(whatIfButton(page)).toBeFocused()
      } finally {
        await context.close()
      }
    })

    test('the popup is one Back step: Back closes it and stays on the memory, Escape also leaves nothing behind', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await open(page)
        await askButton(page).click()
        await expect(dialog(page)).toBeVisible()
        await page.goBack()
        await expect(dialog(page)).toBeHidden()
        expect(new URL(page.url()).pathname).toBe(path)
        await expect(stageDate(page)).toBeVisible()
        // Escape took the same one step: the next Back leaves the memory.
        await askButton(page).click()
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toBeHidden()
        expect(await page.evaluate(() => history.state?.layer)).toBeUndefined()
        await page.goBack()
        await expect.poll(() => new URL(page.url()).pathname).not.toBe(path)
      } finally {
        await context.close()
      }
    })

    test('an answer shows its source memories as chips that open the memory, and the strip marks them while it is shown', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        const bodies: unknown[] = []
        await page.route('**/functions/v1/archive-assistant**', (route) => { bodies.push(route.request().postDataJSON()); return answer(route) })
        await open(page)
        // Kept as well: the mark of a source is not the mark of a keep, and a memory may have both.
        const kept = page.waitForResponse((response) => response.url().includes('/rest/v1/keeps') && response.request().method() === 'POST')
        await keepButton(page).click()
        await kept
        await askButton(page).click()
        await expect(dialog(page).getByText(ARCHIVE_LINE)).toBeVisible()
        // The line is tied to the field and the button, so it is heard before sending.
        await expect(dialog(page).getByLabel('Ask about your memories')).toHaveAccessibleDescription(ARCHIVE_LINE)
        await expect(dialog(page).getByRole('button', { name: 'Ask', exact: true })).toHaveAccessibleDescription(ARCHIVE_LINE)
        await expect(sourceMarks(page)).toHaveCount(0)
        await ask(page)
        await expect(dialog(page).getByText('Tarçınlı elma çayı içtik.')).toBeVisible()
        expect(bodies).toEqual([{ question: 'Piknikte ne içtik?' }])
        await expect(chips(page)).toHaveCount(sources.length)
        for (const [i, source] of sources.entries()) await expect(chips(page).nth(i)).toHaveAttribute('href', `/m/${encodeURIComponent(source.key)}`)
        await expect(chips(page).first().locator('img')).toBeVisible()
        await expect(chips(page).first().locator('time')).toHaveText(/\d{4}/)
        // Marked on the strip: one ring for each date, and the kept memory has its own mark as well.
        await expect(sourceMarks(page)).toHaveCount(new Set(sources.map((source) => source.local)).size)
        await expect(strip(page).locator('[data-source][role], [data-source][aria-label]')).toHaveCount(0)
        await expect(keptDots(page)).toHaveCount(1)
        const ring = (await sourceMarks(page).first().boundingBox())!
        const dot = (await keptDots(page).boundingBox())!
        expect(Math.abs(ring.x + ring.width / 2 - (dot.x + dot.width / 2))).toBeLessThan(2)
        // A chip opens its memory on the stage, in the scope Everyone, at the level on show.
        const other = sources[sources.length - 1]!
        await chips(page).last().click()
        await expect.poll(() => new URL(page.url()).pathname).toBe(`/m/${encodeURIComponent(other.key)}`)
        expect(new URL(page.url()).searchParams.get('of')).toBeNull()
        await expect(stageDate(page)).toBeVisible()
        // Narrow: the sheet gives way to the memory. Wide: the popup stays, and Escape closes it, leaving the memory.
        if (width < 900) await expect(dialog(page)).toBeHidden()
        else {
          await expect(dialog(page).getByText('Tarçınlı elma çayı içtik.')).toBeVisible()
          await page.keyboard.press('Escape')
          await expect(dialog(page)).toBeHidden()
          expect(new URL(page.url()).pathname).toBe(`/m/${encodeURIComponent(other.key)}`)
        }
        // Closed, the answer is not on show and the marks are gone; opened again, both are back.
        await expect(sourceMarks(page)).toHaveCount(0)
        await askButton(page).click()
        await expect(dialog(page).getByText('Tarçınlı elma çayı içtik.')).toBeVisible()
        await expect(sourceMarks(page)).toHaveCount(new Set(sources.map((source) => source.local)).size)
      } finally {
        await context.close()
      }
    })

    test('an answer without evidence says so and has no chips and no marks', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await page.route('**/functions/v1/archive-assistant**', (route) => answer(route, [], NO_EVIDENCE))
        await open(page)
        await askButton(page).click()
        await ask(page, 'Dağda ne yedik?')
        await expect(dialog(page).getByText(NO_EVIDENCE)).toBeVisible()
        await expect(dialog(page).getByRole('list', { name: 'Sources' })).toHaveCount(0)
        await expect(sourceMarks(page)).toHaveCount(0)
      } finally {
        await context.close()
      }
    })

    test('What if is about the photo on show, sends it, and shows the story; a failed story is retried', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        const bodies: { photoId: string; question?: string }[] = []
        await page.route('**/functions/v1/what-if**', (route) => {
          bodies.push(route.request().postDataJSON())
          if (bodies.length === 2) return route.fulfill({ status: 502, json: { error: 'generation_failed' } })
          return story(route, bodies.length > 2 ? bodies[1]!.question : undefined)
        })
        await open(page)
        await whatIfButton(page).click()
        await expect(tab(page, 'What if?')).toHaveAttribute('aria-selected', 'true')
        await expect(dialog(page).getByText(PHOTO_LINE)).toBeVisible()
        await expect(dialog(page).getByRole('button', { name: 'Generate story' })).toHaveAccessibleDescription(PHOTO_LINE)
        const first = await dialog(page).locator('figure img').getAttribute('src')
        expect(first).toBeTruthy()
        await dialog(page).getByRole('button', { name: 'Generate story' }).click()
        await expect(dialog(page).getByRole('heading', { name: 'Ya termos zamanı durdursaydı?' })).toBeVisible()
        await expect(dialog(page).getByText('Kurmaca piknik hikâyesi.')).toBeVisible()
        expect(bodies).toEqual([{ photoId: photos[0]!.message_id }])

        // The story is cleared when the photo on show changes: close, pick the second photo, open again.
        await dialog(page).getByRole('button', { name: 'Close' }).click()
        await expect(dialog(page)).toBeHidden()
        await page.getByRole('group', { name: 'Photos' }).getByRole('button', { name: 'Open photo 2' }).click()
        await whatIfButton(page).click()
        await expect(dialog(page).locator('figure img')).not.toHaveAttribute('src', first!)
        await expect(dialog(page).getByRole('heading', { name: 'Ya termos zamanı durdursaydı?' })).toHaveCount(0)
        const premise = 'Ya termos bir harita saklasaydı?'
        await dialog(page).getByLabel('What if? (optional)').fill(premise)
        await dialog(page).getByRole('button', { name: 'Generate story' }).click()
        await expect(dialog(page).getByRole('alert')).toHaveText(/No story this time\. Try again, or change the premise\./)
        await expect(dialog(page).getByRole('alert')).not.toHaveText(/Could not load/)
        await dialog(page).getByRole('button', { name: 'Try again' }).click()
        await expect(dialog(page).getByText(`Kurmaca hikâye: ${premise}`)).toBeVisible()
        expect(bodies.slice(1)).toEqual(Array(2).fill({ photoId: photos[1]!.message_id, question: premise }))
      } finally {
        await context.close()
      }
    })

    test('closing the popup after the stage moved on under it stays on the memory now on show', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await open(page)
        const first = (await stageDate(page).textContent())!
        for (const how of ['its button', 'Escape', 'Back', 'a reload']) {
          await page.goto(path)
          await expect(stageDate(page)).toHaveText(first)
          await askButton(page).click()
          await expect(dialog(page)).toBeVisible()
          await older(page).click()
          await expect(stageDate(page)).not.toHaveText(first)
          const moved = (await stageDate(page).textContent())!
          const at = new URL(page.url()).pathname
          expect(at, how).not.toBe(path)
          if (how === 'its button') await dialog(page).getByRole('button', { name: 'Close' }).click()
          else if (how === 'Escape') await page.keyboard.press('Escape')
          else if (how === 'Back') await page.goBack()
          else await page.reload()
          await expect(dialog(page), how).toBeHidden()
          await expect(stageDate(page), how).toHaveText(moved)
          await expect.poll(() => new URL(page.url()).pathname, how).toBe(at)
          expect(await page.evaluate(() => history.state?.layer), how).toBeUndefined()
        }
      } finally {
        await context.close()
      }
    })

    test('Forward after Back opens the popup again, and one press closes it', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await open(page)
        await askButton(page).click()
        await expect(dialog(page)).toBeVisible()
        await page.goBack()
        await expect(dialog(page)).toBeHidden()
        await page.goForward()
        await expect(dialog(page)).toBeVisible()
        await dialog(page).getByRole('button', { name: 'Close' }).click()
        await expect(dialog(page)).toBeHidden()
        expect(await page.evaluate(() => history.state?.layer)).toBeUndefined()
        expect(new URL(page.url()).pathname).toBe(path)
        // Leaving the stage with the popup open and coming back finds it open, and Back closes it.
        await askButton(page).click()
        await leaveStage(page)
        await page.goBack()
        await expect(dialog(page)).toBeVisible()
        await page.goBack()
        await expect(dialog(page)).toBeHidden()
        expect(new URL(page.url()).pathname).toBe(path)
      } finally {
        await context.close()
      }
    })

    test('the full-screen photo over the popup closes alone with Escape', async ({ browser }) => {
      test.skip(width < 1180, 'the photo is beside the popup only in a wide window')
      const { context, page } = await windowAt(browser, width, height)
      try {
        await open(page)
        await askButton(page).click()
        await expect(dialog(page)).toBeVisible()
        await stagePhoto(page).click()
        const viewer = page.getByRole('dialog', { name: 'Photo' })
        await expect(viewer).toBeVisible()
        await viewer.getByRole('img').first().click()
        await page.keyboard.press('Escape')
        await expect(viewer).toHaveCount(0)
        await expect(dialog(page)).toBeVisible()
        expect(await page.evaluate(() => history.state?.layer)).toBe('ask')
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toBeHidden()
        expect(await page.evaluate(() => history.state?.layer)).toBeUndefined()
      } finally {
        await context.close()
      }
    })

    test('questions, answers and stories stay while the friend browses, and are gone after a reload', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await page.route('**/functions/v1/archive-assistant**', (route) => answer(route))
        await page.route('**/functions/v1/what-if**', (route) => story(route))
        await open(page)
        await askButton(page).click()
        await ask(page)
        await expect(dialog(page).getByText('Tarçınlı elma çayı içtik.')).toBeVisible()
        await tab(page, 'What if?').click()
        await dialog(page).getByRole('button', { name: 'Generate story' }).click()
        await expect(dialog(page).getByText('Kurmaca piknik hikâyesi.')).toBeVisible()
        // Closed and opened again, on another memory: the answer is there; the story is not, as the photo is another.
        await dialog(page).getByRole('button', { name: 'Close' }).click()
        await expect(dialog(page)).toBeHidden()
        const step = (await older(page).isEnabled()) ? older(page) : newer(page)
        const date = await stageDate(page).textContent()
        await step.click()
        await expect(stageDate(page)).not.toHaveText(date!)
        await askButton(page).click()
        await expect(dialog(page).getByText('Tarçınlı elma çayı içtik.')).toBeVisible()
        await expect(dialog(page).getByText('Piknikte ne içtik?')).toBeVisible()
        await tab(page, 'What if?').click()
        await expect(dialog(page).getByText('Kurmaca piknik hikâyesi.')).toHaveCount(0)
        await page.reload()
        await expect(stageDate(page)).toBeVisible()
        await askButton(page).click()
        await expect(dialog(page).getByText('Tarçınlı elma çayı içtik.')).toHaveCount(0)
        await expect(dialog(page).getByText('Piknikte ne içtik?')).toHaveCount(0)
      } finally {
        await context.close()
      }
    })

    test('when the shared limit is reached a line counts down, both send buttons are off, and the archive stays usable', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        let asked = 0
        await page.route('**/functions/v1/archive-assistant**', (route) => {
          asked += 1
          if (asked === 1) return route.fulfill({ status: 429, headers: { 'Retry-After': '4', 'Access-Control-Expose-Headers': 'Retry-After' }, json: { error: 'rate_limited' } })
          return answer(route)
        })
        await open(page)
        await askButton(page).click()
        await ask(page)
        const wait = dialog(page).getByRole('status').filter({ hasText: /AI is busy/ })
        await expect(wait).toHaveText(/AI is busy\. Try again in [34]s\./)
        const said = await wait.textContent()
        await expect(dialog(page).getByRole('button', { name: 'Ask', exact: true })).toBeDisabled()
        await tab(page, 'What if?').click()
        await expect(dialog(page).getByRole('button', { name: 'Generate story' })).toBeDisabled()
        await tab(page, 'Ask the archive').click()
        // The question is back in the field, and the stage still works while the line counts down.
        await expect(dialog(page).getByLabel('Ask about your memories')).toHaveValue('Piknikte ne içtik?')
        if (width >= 900) {
          const date = await stageDate(page).textContent()
          await ((await older(page).isEnabled()) ? older(page) : newer(page)).click()
          await expect(stageDate(page)).not.toHaveText(date!)
        }
        // The line counts down for the eye; a screen reader was told once, not every second.
        await expect(dialog(page).getByText('AI is busy. Try again in 1s.')).toBeVisible()
        await expect(wait).toHaveText(said!)
        await expect(wait).toBeHidden({ timeout: 8000 })
        await dialog(page).getByRole('button', { name: 'Ask', exact: true }).click()
        await expect(dialog(page).getByText('Tarçınlı elma çayı içtik.')).toBeVisible()
        expect(asked).toBe(2)
      } finally {
        await context.close()
      }
    })

    test('a lost session is handled as elsewhere', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await page.route('**/functions/v1/archive-assistant**', (route) => route.fulfill({ status: 401, json: { error: 'invalid_session' } }))
        await open(page)
        await page.route('**/rest/v1/rpc/current_person*', (route) => route.fulfill({ json: [] }))
        await askButton(page).click()
        await ask(page)
        await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
      } finally {
        await context.close()
      }
    })

    test('nothing scrolls sideways with the popup open', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      try {
        await page.route('**/functions/v1/archive-assistant**', (route) => answer(route))
        await open(page)
        await askButton(page).click()
        await ask(page)
        await expect(chips(page)).toHaveCount(sources.length)
        await expectNoSidewaysScroll(page)
        const box = (await dialog(page).boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(width)
        // It stands above the strip, so the strip and its marks stay in view.
        expect(box.y + box.height).toBeLessThanOrEqual((await strip(page).boundingBox())!.y)
      } finally {
        await context.close()
      }
    })
  })
}

test.describe('Ask Ezeli at other widths', () => {
  for (const width of [320, 900, 1180]) {
    test(`at ${width} px the page does not scroll sideways, with the popup open on both parts`, async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, width === 320 ? 640 : 800)
      try {
        await open(page)
        await askButton(page).click()
        await expectNoSidewaysScroll(page)
        await tab(page, 'What if?').click()
        await expectNoSidewaysScroll(page)
        const box = (await dialog(page).boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(width)
        if (width >= 900) expect(Math.abs(box.width - 380)).toBeLessThan(2)
      } finally {
        await context.close()
      }
    })
  }

  test('from 1180 px the stage moves aside and nothing is covered; below it the popup may cover the photo', async ({ browser }) => {
    for (const width of [1180, 1440]) {
      const { context, page } = await openWide(browser, addPerson(fruit('AI Reader')), { width })
      try {
        await expect(stageDate(page)).toBeVisible()
        await page.goto(path)
        await expect(page.getByRole('group', { name: 'Photos' })).toBeVisible()
        const photo = page.getByRole('figure').locator('.photo')
        const before = (await photo.boundingBox())!
        await askButton(page).click()
        await expect(dialog(page)).toBeVisible()
        await expect.poll(async () => (await photo.boundingBox())!.x).toBeGreaterThanOrEqual(412 - 1)
        const box = (await dialog(page).boundingBox())!
        expect(before.x).toBeLessThan(box.x + box.width)
        for (const covered of [photo, stageDate(page), older(page), newer(page), page.getByRole('region', { name: 'Comments' })]) {
          const other = (await covered.boundingBox())!
          const apart = other.x >= box.x + box.width || other.x + other.width <= box.x || other.y >= box.y + box.height || other.y + other.height <= box.y
          expect(apart, `${width}`).toBe(true)
        }
        await expectNoSidewaysScroll(page)
      } finally {
        await context.close()
      }
    }
  })

  test('at 900 px with twelve names the button does not push play or the count out of the window', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 900, 700)
    try {
      await page.route('**/rest/v1/rpc/people_page*', (route) => route.fulfill({ json: Array.from({ length: 12 }, (_, i) => ({ id: `meyve-${i}`, name: `Meyve ${i}` })) }))
      await open(page)
      await expect(page.getByRole('group', { name: 'Whose memories' }).getByRole('button')).toHaveCount(14)
      const inside = async (locator: ReturnType<typeof page.locator>) => {
        const box = (await locator.boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(900)
      }
      for (const open of [false, true]) {
        if (open) await askButton(page).click()
        await inside(askButton(page))
        await inside(strip(page).getByRole('button', { name: 'Play' }))
        await inside(strip(page).getByText(/^\d+ of \d+$/))
        const play = (await strip(page).getByRole('button', { name: 'Play' }).boundingBox())!
        const row = (await page.getByRole('group', { name: 'Whose memories' }).boundingBox())!
        expect(row.x + row.width).toBeLessThanOrEqual(play.x)
        await expectNoSidewaysScroll(page)
      }
      const box = (await dialog(page).boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(900)
      expect(box.y).toBeGreaterThanOrEqual(0)
    } finally {
      await context.close()
    }
  })
})

test.describe('Ask Ezeli in Turkish', () => {
  test('every label is Turkish, and the two disclosure lines are the ones of PR 115', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 1440, 900, 'tr-TR')
    try {
      await page.route('**/functions/v1/archive-assistant**', (route) => answer(route))
      await page.goto(addPerson(fruit('AI Reader')))
      await expect(stageDate(page)).toBeVisible()
      await page.goto(path)
      await expect(strip(page).getByRole('button', { name: 'Ezeli’ye sor' })).toBeVisible()
      await expect(whatIfButton(page)).toHaveText('Ya öyle olsaydı?')
      await askButton(page).click()
      await expect(tab(page, 'Arşive sor')).toHaveAttribute('aria-selected', 'true')
      await dialog(page).getByRole('button', { name: 'Genişlet' }).click()
      await dialog(page).getByRole('button', { name: 'Daralt' }).click()
      await expect(dialog(page).getByText('Soru sorduğunda sorun ve eşleşen arşiv alıntıları, yazar adlarıyla birlikte Groq’a gönderilir.')).toBeVisible()
      await dialog(page).getByLabel('Anılar hakkında soru sor').fill('Piknikte ne içtik?')
      await dialog(page).getByRole('button', { name: 'Sor', exact: true }).click()
      await expect(dialog(page).getByRole('list', { name: 'Kaynaklar' })).toBeVisible()
      await tab(page, 'Ya öyle olsaydı?').click()
      await expect(dialog(page).getByText('Hikâye üretirken varsayımın ve seçili fotoğrafın küçük resmi Groq’a gönderilir.')).toBeVisible()
      await expect(dialog(page).getByLabel('Ya … olsaydı? (isteğe bağlı)')).toBeVisible()
      await expect(dialog(page).getByRole('button', { name: 'Kapat' })).toBeVisible()
      await page.route('**/functions/v1/what-if**', (route) => route.fulfill({ status: 502, json: { error: 'generation_failed' } }))
      await dialog(page).getByRole('button', { name: 'Hikâye üret' }).click()
      await expect(dialog(page).getByRole('alert')).toHaveText(/Bu sefer hikâye çıkmadı\. Tekrar dene ya da varsayımı değiştir\./)
    } finally {
      await context.close()
    }
  })
})

// The pictures for the pull request, on the made-up chat: EVIDENCE=1 pnpm exec playwright test archive-ai
// writes docs/evidence/ask-124-*.png. The answer and the story are invented.
for (const [where, width, height] of [['phone', 390, 844], ['desktop', 1440, 900]] as const) {
  for (const scheme of ['dark', 'light'] as const) {
    test(`pictures: ${where} ${scheme}`, async ({ browser }) => {
      test.skip(!process.env.EVIDENCE, 'only when the pictures are made')
      const { context, page } = await windowAt(browser, width, height, 'en-US', scheme)
      try {
        await page.route('**/functions/v1/archive-assistant**', (route) => answer(route, sources.map((source) => source.key), 'Piknikte tarçınlı elma çayı içtiniz, termosu da Limon getirmişti.'))
        await page.route('**/functions/v1/what-if**', (route) => route.fulfill({ json: { photoId: route.request().postDataJSON().photoId, title: 'Termos haritayı saklıyordu', story: 'Piknik sepetinin dibinde, termosun kapağının altında katlanmış bir harita çıktı. Hiçbirimiz onu oraya koymamıştık.' } }))
        await open(page)
        await askButton(page).click()
        await ask(page, 'Piknikte ne içtik?')
        await expect(chips(page)).toHaveCount(sources.length)
        await expect(sourceMarks(page).first()).toBeVisible()
        await page.waitForTimeout(400)
        await page.screenshot({ path: `docs/evidence/ask-124-archive-${where}-${scheme}.png` })
        await tab(page, 'What if?').click()
        await dialog(page).getByLabel('What if? (optional)').fill('Ya termos bir harita saklasaydı?')
        await dialog(page).getByRole('button', { name: 'Generate story' }).click()
        await expect(dialog(page).getByRole('heading', { name: 'Termos haritayı saklıyordu' })).toBeVisible()
        await page.waitForTimeout(400)
        await page.screenshot({ path: `docs/evidence/ask-124-whatif-${where}-${scheme}.png` })
      } finally {
        await context.close()
      }
    })
  }
}
