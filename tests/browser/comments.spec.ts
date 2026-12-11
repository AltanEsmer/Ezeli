// Comments, as friends use them on a phone, against the local Supabase. The memory is one the real
// import saved (import.setup.ts); people are made with the real owner commands. The tests run
// side by side on that one memory, so each finds its own comments by their text.
import { type Browser, type Page, expect, test } from '@playwright/test'
import { addPerson, apiUrl, fruit, ownerCommand, publishableKey, secretKey } from './support.ts'

const CHAT = 'Kaş Tatili'
let path = ''

test.beforeAll(async () => {
  const found = await fetch(`${apiUrl}/rest/v1/memories?select=key,chats!inner(name)&chats.name=eq.${encodeURIComponent(CHAT)}`, {
    headers: { apikey: secretKey },
  })
  path = `/m/${((await found.json()) as { key: string }[])[0]!.key}`
})

async function device(browser: Browser, locale: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale })
  return { context, page: await context.newPage() }
}

// Signs in with a personal link and opens the memory.
async function open(page: Page, link: string) {
  await page.goto(link)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

const notes = (page: Page) => page.getByRole('region', { name: /^(Comments|Yorumlar)$/ })
const note = (page: Page, text: string) => page.getByRole('article').filter({ hasText: text })

async function write(page: Page, text: string, label = 'Add comment') {
  await page.getByRole('textbox').fill(text)
  await page.getByRole('button', { name: label }).click()
}

test.describe('comments', () => {
  for (const [where, width, height] of [['on a phone', 390, 844], ['on a PC', 1440, 900]] as const) {
    test(`expands comments ${where}, keeps the draft, and returns to the memory`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US', colorScheme: width < 900 ? 'dark' : 'light' })
      const page = await context.newPage()
      try {
        await open(page, addPerson(fruit('Limon')))
        const draft = `Kumsalda taş topladık. ${width}`
        const expand = page.getByRole('button', { name: 'Expand comments' })
        const field = page.getByRole('textbox', { name: 'Add your note' })
        const reader = page.getByRole('dialog', { name: 'Comments' })
        await field.fill(draft)
        await expect(page.getByRole('button', { name: 'Add comment' })).toBeEnabled()
        await expand.click({ timeout: 5000 })
        const collapse = reader.getByRole('button', { name: 'Collapse comments' })
        await expect(collapse).toBeFocused()
        await expect(reader.getByRole('textbox')).toHaveValue(draft)
        await expect(page.getByRole('region', { name: 'Conversation' })).toBeHidden()
        const box = (await reader.boundingBox())!
        expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(1)
        await page.keyboard.press('Shift+Tab')
        await expect(reader.getByRole('button', { name: 'Add comment' })).toBeFocused()
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press('Tab')
          expect(await reader.evaluate((el) => el.contains(document.activeElement))).toBe(true)
        }
        await page.keyboard.press('Escape')
        await expect(expand).toBeFocused()
        await expect(reader).toBeHidden()
        await expect(field).toHaveValue(draft)
        if (width > 900) {
          const askEzeli = page.getByRole('dialog', { name: 'Ask Ezeli' })
          await page.getByRole('button', { name: 'Ask Ezeli' }).click()
          await expect(askEzeli).toBeVisible()
          await expand.click()
          await expect(askEzeli).toBeHidden()
          await collapse.click()
          await expect(expand).toBeFocused()
        }
        await expand.click({ timeout: 5000 })
        await reader.getByRole('button', { name: 'Add comment' }).click()
        await expect(reader.getByText(draft)).toBeInViewport()
        if (process.env.EVIDENCE === 'reader') {
          await reader.getByRole('textbox').focus()
          await page.screenshot({ path: `docs/evidence/reader-148-comments-${width < 900 ? 'phone' : 'desktop'}.png`, animations: 'disabled', scale: 'css' })
        }
        await page.goBack()
        await expect(reader).toBeHidden()
        await expect(expand).toBeFocused()
        await expect(note(page, draft)).toBeVisible()
        expect(new URL(page.url()).pathname).toBe(path)
      } finally {
        await context.close()
      }
    })
  }
  test('a friend adds a comment, it appears at once with name and time, keeps its line breaks and stays after a reload', async ({ browser }) => {
    const { context, page } = await device(browser, 'en-US')
    const name = fruit('Limon')
    await open(page, addPerson(name))
    const talk = page.getByRole('region', { name: 'Conversation' })

    await write(page, '  İlk satır\n\nüçüncü <b>satır</b> & &amp;  ')

    const added = note(page, 'İlk satır')
    await expect(added).toHaveCount(1)
    await expect(added.getByText(name, { exact: true })).toHaveText(name)
    await expect(added.locator('time')).toHaveText(/\d{4}.*\d{1,2}:\d{2}/)
    // Written text is text: the line breaks are kept, the angle brackets are not markup.
    expect(await added.getByRole('paragraph').evaluate((el: HTMLElement) => el.innerText)).toBe('İlk satır\n\nüçüncü <b>satır</b> & &amp;')
    await expect(added.locator('b')).toHaveCount(0)
    await expect(page.getByRole('textbox')).toHaveValue('')
    // The comment sits below the conversation and is not part of it.
    expect((await added.boundingBox())!.y).toBeGreaterThan((await talk.boundingBox())!.y + (await talk.boundingBox())!.height)
    await expect(talk.getByText('İlk satır')).toHaveCount(0)
    await expect(notes(page).getByText('Written here in Ezeli, later. Not part of the old chat.')).toBeVisible()

    await page.reload()
    await expect(note(page, 'İlk satır')).toHaveCount(1)
    await expect(note(page, 'İlk satır').getByText(name, { exact: true })).toHaveText(name)
    await context.close()
  })

  test('comments sit under their own heading, and the name, the text and the field are marked as Turkish', async ({ browser }) => {
    const { context, page } = await device(browser, 'en-US')
    const name = fruit('Limon')
    await open(page, addPerson(name))
    await write(page, 'Çok güzel bir gündü')

    await expect(notes(page).getByRole('heading', { level: 2, name: 'Comments' })).toBeVisible()
    const added = note(page, 'Çok güzel')
    await expect(added.getByText(name, { exact: true })).toHaveAttribute('lang', 'tr')
    await expect(added.getByText('Çok güzel bir gündü')).toHaveAttribute('lang', 'tr')
    // The comments come after the conversation, and the field after the comments.
    const talk = (await page.getByRole('region', { name: 'Conversation' }).boundingBox())!
    const heading = (await notes(page).getByRole('heading', { level: 2 }).boundingBox())!
    expect(heading.y).toBeGreaterThan(talk.y + talk.height)
    expect((await page.getByRole('textbox').boundingBox())!.y).toBeGreaterThan((await added.boundingBox())!.y)
    await expect(page.getByRole('textbox', { name: 'Add your note' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await context.close()
  })

  test('the same screen in Turkish, and an empty or blank comment cannot be added', async ({ browser }) => {
    const { context, page } = await device(browser, 'tr-TR')
    await open(page, addPerson(fruit('Karpuz')))

    await expect(notes(page).getByText("Ezeli'de sonradan yazıldı. Eski sohbetin parçası değil.")).toBeVisible()
    await page.getByRole('button', { name: 'Yorumları genişlet' }).click()
    await page.getByRole('dialog', { name: 'Yorumlar' }).getByRole('button', { name: 'Yorumları daralt' }).click()
    const add = page.getByRole('button', { name: 'Yorum ekle' })
    await expect(add).toBeDisabled()
    await page.getByRole('textbox').fill('  \n  ')
    await expect(add).toBeDisabled()
    await page.getByRole('textbox').fill('Güzel gündü')
    await add.click()
    await expect(note(page, 'Güzel gündü').getByRole('button', { name: 'Sil' })).toBeVisible()
    await context.close()
  })

  test('deleting asks once, and the comment is gone for good once confirmed', async ({ browser }) => {
    const { context, page } = await device(browser, 'en-US')
    await open(page, addPerson(fruit('Fıstık')))
    await write(page, 'silinecek not')
    const mine = note(page, 'silinecek not')

    await mine.getByRole('button', { name: 'Delete' }).click()
    await expect(mine.getByText('Delete this comment?')).toBeVisible()
    await mine.getByRole('button', { name: 'Keep it' }).click()
    await expect(mine).toBeVisible()
    await expect(mine.getByText('Delete this comment?')).toHaveCount(0)

    await mine.getByRole('button', { name: 'Delete' }).click()
    // On a phone a finger needs 44 px.
    expect((await mine.getByRole('button', { name: 'Yes, delete' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await mine.getByRole('button', { name: 'Yes, delete' }).click()
    await expect(mine).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(notes(page)).toBeVisible()
    await expect(note(page, 'silinecek not')).toHaveCount(0)
    await context.close()
  })

  test('only the writer and an owner can delete a comment, and nobody can edit one', async ({ browser }) => {
    const writer = await device(browser, 'en-US')
    const other = await device(browser, 'en-US')
    const boss = await device(browser, 'en-US')
    await open(writer.page, addPerson(fruit('Limon')))
    await open(other.page, addPerson(fruit('Çilek')))
    await open(boss.page, addPerson(fruit('İncir'), { owner: true }))
    await write(writer.page, 'ortak anı')
    await expect(note(writer.page, 'ortak anı')).toBeVisible()

    // Another friend sees it, with no way to delete or edit it.
    await other.page.reload()
    const theirs = note(other.page, 'ortak anı')
    await expect(theirs).toBeVisible()
    await expect(theirs.getByRole('button')).toHaveCount(0)
    await expect(other.page.getByRole('textbox')).toHaveCount(1)
    // The app does not offer it, and asking the server directly is refused too.
    const token = await other.page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!
      return JSON.parse(localStorage.getItem(key)!).access_token as string
    })
    const headers = { apikey: publishableKey, authorization: `Bearer ${token}`, 'content-type': 'application/json', prefer: 'return=representation' }
    const where = `${apiUrl}/rest/v1/comments?body=eq.${encodeURIComponent('ortak anı')}`
    expect(await (await fetch(where, { method: 'DELETE', headers })).json()).toEqual([])
    expect((await fetch(where, { method: 'PATCH', headers, body: JSON.stringify({ body: 'değişti' }) })).ok).toBe(false)
    await writer.page.reload()
    await expect(note(writer.page, 'ortak anı')).toBeVisible()

    // An owner can delete it.
    await boss.page.reload()
    const toBoss = note(boss.page, 'ortak anı')
    await toBoss.getByRole('button', { name: 'Delete' }).click()
    await toBoss.getByRole('button', { name: 'Yes, delete' }).click()
    await expect(toBoss).toHaveCount(0)
    await writer.page.reload()
    await expect(notes(writer.page)).toBeVisible()
    await expect(note(writer.page, 'ortak anı')).toHaveCount(0)
    for (const { context } of [writer, other, boss]) await context.close()
  })

  test('a visitor with no link sees no comments, and the owner list shows who has commented', async ({ browser }) => {
    const friend = await device(browser, 'en-US')
    const visitor = await device(browser, 'en-US')
    const name = fruit('Karpuz')
    await open(friend.page, addPerson(name))
    await write(friend.page, 'sadece arkadaşlar görür')
    await expect(note(friend.page, 'sadece arkadaşlar görür')).toBeVisible()

    await visitor.page.goto(path)
    await expect(visitor.page.getByText('Ezeli is private')).toBeVisible()
    await expect(visitor.page.getByText('sadece arkadaşlar görür')).toHaveCount(0)
    const read = await fetch(`${apiUrl}/rest/v1/comments?select=body`, { headers: { apikey: publishableKey } })
    expect(read.ok).toBe(false)

    const row = ownerCommand(['person', 'list']).stdout.split('\n').find((line) => line.includes(name))
    expect(row).toMatch(/yes +no +1 +\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/)

    // A comment that is deleted no longer counts.
    await note(friend.page, 'sadece arkadaşlar görür').getByRole('button', { name: 'Delete' }).click()
    await note(friend.page, 'sadece arkadaşlar görür').getByRole('button', { name: 'Yes, delete' }).click()
    await expect(note(friend.page, 'sadece arkadaşlar görür')).toHaveCount(0)
    expect(ownerCommand(['person', 'list']).stdout.split('\n').find((line) => line.includes(name))).toMatch(/yes +no +0 +\d{4}-\d{2}-\d{2}/)
    await friend.context.close()
    await visitor.context.close()
  })

  test('the date of a comment is in the language the app is set to, not the phone\'s', async ({ browser }) => {
    for (const [locale, chosen] of [['en-US', 'tr'], ['tr-TR', 'en']] as const) {
      const { context, page } = await device(browser, locale)
      await open(page, addPerson(fruit('Limon')))
      const text = `tarih ${chosen} ${Date.now()}`
      const token = await accessToken(page)
      await fetch(`${apiUrl}/rest/v1/rpc/set_my_language`, {
        method: 'POST',
        headers: { apikey: publishableKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ chosen }),
      })
      await page.reload()
      await page.getByRole('textbox').fill(text)
      await page.getByRole('button', { name: chosen === 'tr' ? 'Yorum ekle' : 'Add comment' }).click()

      const time = note(page, text).locator('time')
      const moment = (await time.getAttribute('datetime'))!
      // The same moment written in the app's language, and not in the other one.
      const written = (lang: string) => new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(moment))
      await expect(time).toHaveText(written(chosen))
      expect(written(chosen)).not.toBe(written(chosen === 'tr' ? 'en' : 'tr'))
      await context.close()
    }
  })

  test('a delete the server did not perform is not shown as done, and a dead session leads to the private page', async ({ browser }) => {
    const { context, page } = await device(browser, 'en-US')
    const name = fruit('Fıstık')
    await open(page, addPerson(name))
    await write(page, 'silinemeyen not')
    const mine = note(page, 'silinemeyen not')
    await expect(mine).toBeVisible()

    // The database answers a refused delete with no rows and no error.
    await page.route('**/rest/v1/comments?*', async (route) => (route.request().method() === 'DELETE' ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }) : route.continue()))
    await mine.getByRole('button', { name: 'Delete' }).click()
    await mine.getByRole('button', { name: 'Yes, delete' }).click()
    await expect(mine.getByRole('alert')).toHaveText('Could not delete. Try again.')
    await expect(mine).toBeVisible()
    await page.unroute('**/rest/v1/comments?*')

    // The link is replaced while the page is open: deleting and adding both lead to the private page.
    expect(ownerCommand(['person', 'relink', '--name', name]).status).toBe(0)
    await mine.getByRole('button', { name: 'Delete' }).click()
    await mine.getByRole('button', { name: 'Yes, delete' }).click()
    await expect(page.getByText('Ezeli is private')).toBeVisible()
    await context.close()

    const other = await device(browser, 'en-US')
    await open(other.page, addPerson(fruit('Çilek')))
    await expect(note(other.page, 'silinemeyen not')).toBeVisible()
    const late = await device(browser, 'en-US')
    const lateName = fruit('İncir')
    await open(late.page, addPerson(lateName))
    expect(ownerCommand(['person', 'relink', '--name', lateName]).status).toBe(0)
    await write(late.page, 'geç kalmış')
    await expect(late.page.getByText('Ezeli is private')).toBeVisible()
    await other.context.close()
    await late.context.close()
  })
})

const accessToken = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!
    return JSON.parse(localStorage.getItem(key)!).access_token as string
  })
