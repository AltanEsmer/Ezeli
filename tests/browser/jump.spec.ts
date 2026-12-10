// The jump box, as friends use it, on the memories the real import saved (import.setup.ts, jump.setup.ts):
// opened from the header or with a key, it finds a line, a comment, a person, a year or a month. Comments are
// written through the app. The searches that cover the matching rules run on a phone; what the box does is
// checked at both sizes.
import { type Browser, type Page, expect, test } from '@playwright/test'
import { addPerson, apiUrl, appUrl, expectNoSidewaysScroll, findLines, fruit, jumpBox, jumpButton, jumpField, jumpGroup, jumpLines, openJump, ownerCommand, publishableKey, scopeButton, scopeOf, stageDate, stepTo } from './support.ts'

const JULY14 = 'Jul 14, 2023'
const nothing = (page: Page) => jumpBox(page).locator('strong', { hasText: 'Nothing found' })
const heard = (page: Page) => jumpBox(page).getByRole('status')
// Types words, presses Enter and waits for the answer to be on show, so a check of what is not there is of the answer.
async function searchFor(page: Page, words: string) {
  const answered = page.waitForResponse(/\/rpc\/search_memories/)
  await jumpField(page).fill(words)
  await jumpField(page).press('Enter')
  await answered
  await expect(jumpBox(page).getByText('Searching')).toHaveCount(0)
}
const hint = (page: Page) => jumpBox(page).getByText(/Type a word from the messages or comments/)
const lineDates = (page: Page) => jumpLines(page).locator('small').allTextContents()
const levelOf = (page: Page) => page.evaluate(() => new URLSearchParams(location.search).get('in'))
const memoryMarks = (page: Page) => page.getByRole('region', { name: 'Conversation' }).locator('mark')
const sizes = [['on a phone', 390, 844], ['on a PC', 1440, 900]] as const

// A window at a size, signed in on the stage.
async function windowAt(browser: Browser, width: number, height: number, link = addPerson(fruit('Karpuz')), locale = 'en-US', colorScheme: 'dark' | 'light' = 'dark') {
  const context = await browser.newContext({ viewport: { width, height }, baseURL: appUrl, locale, colorScheme })
  const page = await context.newPage()
  await page.goto(link)
  await expect(stageDate(page)).toBeVisible()
  return { context, page }
}
const march = (n: number) => `Mar ${n}, 2022`

for (const [where, width, height] of sizes) {
  test.describe(`the jump box ${where}`, () => {
    test('opens from the header button, which shows the key hint on a PC, and lists the years and the people when empty', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await expect(jumpBox(page)).toHaveCount(0)
      if (width >= 900) await expect(jumpButton(page)).toContainText('/')
      else expect((await jumpButton(page).boundingBox())!.width).toBeGreaterThanOrEqual(44)

      await openJump(page)

      await expect(jumpBox(page)).toBeVisible()
      await expect(hint(page)).toBeVisible()
      await expect(jumpGroup(page, 'Years').getByRole('option', { name: /^2022/ })).toBeVisible()
      // A year and its count are on one line.
      expect(await jumpGroup(page, 'Years').getByRole('option').first().evaluate((option) => option.getBoundingClientRect().height)).toBeLessThan(60)
      await expect(jumpGroup(page, 'People').getByRole('option', { name: 'Limon', exact: true })).toBeVisible()
      await expect(jumpGroup(page, 'Lines and comments')).toHaveCount(0)
      await expectNoSidewaysScroll(page)
      await context.close()
    })

    test('a word from a message finds that line with its writer and date, and opens the memory at it with the words marked, with everyone on show', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      // From a person's scope: the memory opens in the scope Everyone.
      await page.goto('/?of=limon')
      await expect(scopeButton(page, 'Limon')).toHaveAttribute('aria-pressed', 'true')
      await openJump(page)

      await jumpField(page).fill('TEKNEYE')

      await expect(jumpLines(page)).toHaveCount(1)
      await expect(jumpLines(page)).toContainText('Limon')
      await expect(jumpLines(page)).toContainText(JULY14)
      await expect(jumpLines(page).locator('mark')).toHaveText(/tekneye/i)
      // The marked word is in the text colour, which holds on a selected row too, and the line is in Inter.
      expect(await jumpLines(page).locator('mark').evaluate((mark) => {
        const probe = document.body.appendChild(document.createElement('i'))
        probe.style.color = 'var(--text)'
        const text = getComputedStyle(probe).color
        probe.remove()
        return [getComputedStyle(mark).color === text, getComputedStyle(mark).fontFamily.startsWith('Inter')]
      })).toEqual([true, true])
      await expect(heard(page)).toHaveText('1 line found')
      await jumpLines(page).click()

      await expect(jumpBox(page)).toHaveCount(0)
      await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')
      await expect(memoryMarks(page)).toHaveText(/tekneye/i)
      await expect(memoryMarks(page)).toBeInViewport()
      await expect(page).toHaveURL(/\/m\/[^/?#]+$/)
      await expect(scopeButton(page, 'Everyone')).toHaveAttribute('aria-pressed', 'true')
      expect(await scopeOf(page)).toBeNull()
      // Another scope that holds the memory leaves it as it is: the words stay marked.
      await scopeButton(page, 'Limon').click()
      await expect.poll(() => scopeOf(page)).toBe('limon')
      await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')
      await expect(memoryMarks(page)).toHaveText(/tekneye/i)
      await context.close()
    })

    test('a line of the memory on show is found and marked too', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await findLines(page, 'tekneye')
      await jumpLines(page).click()
      await expect(memoryMarks(page)).toHaveText(/tekneye/i)
      await findLines(page, 'ışık')
      await jumpLines(page).click()

      await expect(memoryMarks(page)).toHaveText('Işık')
      await expect(memoryMarks(page)).toBeInViewport()
      await context.close()
    })

    test('a person is found by name, whatever the capital letters or Turkish letters, and chosen as the scope', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await openJump(page)

      await jumpField(page).fill('FISTIK')

      const person = jumpGroup(page, 'People').getByRole('option')
      await expect(person).toHaveCount(1)
      await expect(person).toHaveText('Fıstık')
      await expect(person.locator('mark')).toHaveText('Fıstık')
      await person.click()

      await expect(jumpBox(page)).toHaveCount(0)
      await expect(scopeButton(page, 'Fıstık')).toHaveAttribute('aria-pressed', 'true')
      await expect.poll(() => scopeOf(page)).toBe('fistik')
      await context.close()
    })

    test('a year is found, and chosen, opens the strip at that year; a month at that month', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await openJump(page)
      await jumpField(page).fill('2022')

      await expect(jumpGroup(page, 'Years').getByRole('option')).toHaveCount(1)
      await expect(jumpGroup(page, 'Months').getByRole('option', { name: /^March 2022/ })).toBeVisible()
      await jumpGroup(page, 'Years').getByRole('option').click()

      await expect(jumpBox(page)).toHaveCount(0)
      await expect.poll(() => levelOf(page)).toBe('2022')
      await expect(stageDate(page)).toContainText('2022')

      await openJump(page)
      await jumpField(page).fill('march 2022')
      await expect(jumpGroup(page, 'Years')).toHaveCount(0)
      await jumpGroup(page, 'Months').getByRole('option').first().click()

      await expect.poll(() => levelOf(page)).toBe('2022-03')
      await expect(stageDate(page)).toContainText(/March \d+, 2022/)
      await context.close()
    })

    test('Turkish letters work in both directions, and the people and lines are found the same way', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await openJump(page)

      // istanbul, ISTANBUL, İstanbul, İSTANBUL, ıstanbul and Istanbul all find the same four, newest first.
      for (const typed of ['istanbul', 'ISTANBUL', 'İstanbul', 'İSTANBUL', 'ıstanbul', 'Istanbul']) {
        await jumpField(page).fill(typed)
        await expect(jumpLines(page).filter({ hasText: /Mar \d+, 2022/ }), typed).toHaveCount(4)
        expect((await lineDates(page)).map((text) => text.split(' · ')[1]).filter((date) => date?.endsWith('2022')), typed).toEqual([march(4), march(3), march(2), march(1)])
      }
      for (const typed of ['sarki', 'SARKI', 'şarkı', 'ŞARKI']) {
        await jumpField(page).fill(typed)
        await expect(jumpLines(page), typed).toHaveCount(1)
        await expect(jumpLines(page), typed).toContainText(march(5))
      }
      for (const typed of ['cig kofte', 'ÇİĞ KÖFTE', 'çiğ köfte', 'CIG KOFTE', 'cıg köfte']) {
        await jumpField(page).fill(typed)
        await expect(jumpLines(page), typed).toHaveCount(1)
        await expect(jumpLines(page), typed).toContainText(march(6))
      }
      await context.close()
    })

    test('a comment is found as a comment, opens its memory marked, and is gone from the box once deleted', async ({ browser }) => {
      const phrase = `mercimek${Date.now().toString(36)}${width} characteristically disproportionate counterintuitive uncharacteristically incomprehensible institutionalization unpredictability`
      const comment = `This is the beginning of the note: ${phrase} and there is more after it.`
      const { context, page } = await windowAt(browser, width, height)
      await findNothing(page, phrase)
      await page.keyboard.press('Escape')

      await stepTo(page, 'Friday, July 14, 2023')
      await page.getByRole('textbox').fill(comment)
      await page.getByRole('button', { name: 'Add comment' }).click()
      await expect(page.getByText(comment, { exact: true })).toBeVisible()
      await page.goto('/')
      await findLines(page, phrase.toUpperCase())

      await expect(jumpLines(page)).toHaveCount(1)
      await expect(jumpLines(page)).toContainText('Comment')
      await expect(jumpLines(page)).toContainText(phrase.split(' ')[0]!)
      await jumpLines(page).click()
      const note = page.getByRole('region', { name: 'Comments' }).getByRole('article').filter({ hasText: phrase })
      await expect(note.locator('mark')).toHaveText(phrase.split(' '))
      await expect(note.locator('mark').first()).toBeInViewport()
      await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')
      await note.getByRole('button', { name: 'Delete' }).click()
      await note.getByRole('button', { name: 'Yes, delete' }).click()
      await expect(note).toHaveCount(0)

      await openJump(page)
      await jumpField(page).fill(phrase)
      await expect(nothing(page)).toBeVisible()
      await expect(jumpLines(page)).toHaveCount(0)
      await context.close()
    })

    test('the up and down keys move through the results and Enter chooses', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await openJump(page)
      const selected = jumpBox(page).locator('[role="option"][aria-selected="true"]')
      await expect(selected).toHaveCount(0)

      // Years first, then the people: down goes in, up goes back.
      await page.keyboard.press('ArrowDown')
      await expect(selected).toHaveCount(1)
      const first = await selected.textContent()
      await expect(jumpField(page)).toHaveAttribute('aria-activedescendant', (await selected.getAttribute('id'))!)
      await page.keyboard.press('ArrowDown')
      await expect(selected).not.toHaveText(first!)
      await page.keyboard.press('ArrowUp')
      await expect(selected).toHaveText(first!)
      await page.keyboard.press('ArrowUp')
      await expect(selected).toHaveCount(0)

      // Typed: down to the line, Enter opens its memory.
      await jumpField(page).fill('tekneye')
      await expect(jumpLines(page)).toHaveCount(1)
      await page.keyboard.press('ArrowDown')
      await expect(jumpLines(page)).toHaveAttribute('aria-selected', 'true')
      await page.keyboard.press('Enter')

      await expect(jumpBox(page)).toHaveCount(0)
      await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')
      await expect(memoryMarks(page)).toHaveText(/tekneye/i)

      // Down past the years and months lands on a year: Enter opens the strip at it.
      await openJump(page)
      await jumpField(page).fill('2021')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await expect.poll(() => levelOf(page)).toBe('2021')
      await context.close()
    })

    test('says so when nothing is found', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await page.route(/\/rpc\/search_memories/, async (route) => {
        await new Promise((done) => setTimeout(done, 800))
        await route.continue()
      })
      await openJump(page)

      await jumpField(page).fill('zzzyyy')

      await expect(heard(page)).toHaveText('Searching')
      await expect(nothing(page)).toBeVisible()
      await expect(jumpBox(page).getByText('Try another word, or fewer words.')).toBeVisible()
      await expect(heard(page)).toHaveText('Nothing found')
      await expectNoSidewaysScroll(page)
      await context.close()
    })

    test('opens with the slash and with Ctrl or Cmd with K, Escape closes it and the focus goes back, and Back is one step', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      const entries = () => page.evaluate(() => history.length)
      const before = await entries()

      await page.keyboard.press('/')
      await expect(jumpBox(page)).toBeVisible()
      await expect(jumpField(page)).toBeFocused()
      await expect(jumpField(page)).toHaveValue('')
      expect(await entries()).toBe(before + 1)
      // One Back closes it, and the stage is where it was.
      const stage = page.url()
      await page.goBack()
      await expect(jumpBox(page)).toHaveCount(0)
      expect(page.url()).toBe(stage)
      expect(await entries()).toBe(before + 1)

      await page.keyboard.press('Control+k')
      await expect(jumpBox(page)).toBeVisible()
      // The same key on the open box closes it (the browser's own never runs), by the one Back step.
      await page.keyboard.press('Control+k')
      await expect(jumpBox(page)).toHaveCount(0)
      expect(page.url()).toBe(stage)
      await page.keyboard.press('Control+k')
      await expect(jumpBox(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(jumpBox(page)).toHaveCount(0)
      await page.keyboard.press('Meta+k')
      await expect(jumpBox(page)).toBeVisible()
      await jumpBox(page).getByRole('button', { name: 'Close' }).click()
      await expect(jumpBox(page)).toHaveCount(0)

      // The focus goes back to the button that opened it.
      await jumpButton(page).focus()
      await page.keyboard.press('Enter')
      await expect(jumpField(page)).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(jumpButton(page)).toBeFocused()
      await context.close()
    })

    test('holds the focus while it is open', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await openJump(page)
      await jumpField(page).fill('tekneye')
      await expect(jumpLines(page)).toHaveCount(1)

      for (let i = 0; i < 6; i += 1) {
        await page.keyboard.press('Tab')
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
      }
      for (let i = 0; i < 6; i += 1) {
        await page.keyboard.press('Shift+Tab')
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
      }
      await context.close()
    })

    test('the slash is not taken while a field has the focus, and no key opens it over another dialog', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await page.getByRole('textbox').click()
      await page.keyboard.type('a/b')
      await expect(page.getByRole('textbox')).toHaveValue('a/b')
      await expect(jumpBox(page)).toHaveCount(0)

      await page.getByRole('textbox').blur()
      await page.getByRole('button', { name: /^Menu/ }).click()
      await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
      await page.keyboard.press('Control+k')
      await page.keyboard.press('/')
      await expect(jumpBox(page)).toHaveCount(0)
      // Escape closes the menu, not a box.
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await context.close()
    })

    test('the old address of the search opens the stage with the box open, and Back closes it', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)

      await page.goto('/search')

      await expect(jumpBox(page)).toBeVisible()
      await expect(jumpField(page)).toBeFocused()
      await expect(stageDate(page)).toBeVisible()
      expect(new URL(page.url()).pathname).toBe('/')
      await page.goBack()
      await expect(jumpBox(page)).toHaveCount(0)
      expect(new URL(page.url()).pathname).toBe('/')
      await context.close()
    })

    test('opens over another page: Escape stays there, and a choice goes to the stage with Back leading back', async ({ browser }) => {
      const { context, page } = await windowAt(browser, width, height)
      await page.goto('/who-said-it')
      await expect(page).toHaveURL(/\/who-said-it$/)

      await openJump(page)
      await page.keyboard.press('Escape')
      await expect(jumpBox(page)).toHaveCount(0)
      await expect(page).toHaveURL(/\/who-said-it$/)

      await openJump(page)
      await jumpField(page).fill('tekneye')
      await jumpLines(page).click()
      await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')
      await expect(memoryMarks(page)).toHaveText(/tekneye/i)
      await page.goBack()
      await expect(page).toHaveURL(/\/who-said-it$/)

      // A person chosen there opens the stage with that person on show.
      await openJump(page)
      await jumpGroup(page, 'People').getByRole('option', { name: 'Limon', exact: true }).click()
      await expect(stageDate(page)).toBeVisible()
      await expect.poll(() => scopeOf(page)).toBe('limon')
      await page.goBack()
      await expect(page).toHaveURL(/\/who-said-it$/)
      await context.close()
    })
  })
}

async function findNothing(page: Page, words: string) {
  await openJump(page)
  await searchFor(page, words)
  await expect(nothing(page)).toBeVisible()
}

test.describe('the matching rules, on a phone', () => {
  test('several words narrow the result, also when they are in different places', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    await jumpField(page).fill('ışık')
    await expect(jumpLines(page)).toHaveCount(1)
    await jumpField(page).fill('ışık tekneye')
    await expect(jumpLines(page)).toHaveCount(1)
    await expect(jumpLines(page)).toContainText(JULY14)
    await jumpField(page).fill('ışık tekneye istanbul')
    await expect(nothing(page)).toBeVisible()
    await context.close()
  })

  test('takes the typed words as plain text, never as a pattern', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    for (const typed of ['%%', '___', '.*', 'k%', 'k_k', '%\\', "'; drop table messages; --"]) {
      await searchFor(page, typed)
      await expect(nothing(page), typed).toBeVisible()
    }
    for (const typed of ['100%', 'indirim_var', 'var \\ ve']) {
      await jumpField(page).fill(typed)
      await expect(jumpLines(page), typed).toHaveCount(1)
      await expect(jumpLines(page), typed).toContainText(march(7))
    }
    await jumpField(page).fill('indirim.var')
    await expect(nothing(page)).toBeVisible()
    await context.close()
  })

  test('a word matches only at the start of a word, in messages and in names', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    // "ali" is inside "Şeftali", "ece" inside "gece", "imon" inside the name Limon.
    for (const typed of ['ali', 'ece', 'imon', 'ftali', 'ilek']) {
      await searchFor(page, typed)
      await expect(jumpLines(page), typed).toHaveCount(0)
      await expect(jumpGroup(page, 'People').getByRole('option'), typed).toHaveCount(0)
    }
    await jumpField(page).fill('sef')
    await expect(jumpLines(page)).toHaveCount(1)
    await expect(jumpLines(page)).toContainText(march(8))
    await jumpField(page).fill('ista')
    await expect(jumpLines(page).filter({ hasText: /Mar \d+, 2022/ })).toHaveCount(4)
    await jumpField(page).fill('gec')
    await expect(jumpLines(page).filter({ hasText: march(9) })).toHaveCount(1)
    await jumpField(page).fill('lim')
    await expect(jumpGroup(page, 'People').getByRole('option', { name: 'Limon', exact: true })).toBeVisible()
    // A word after a punctuation mark is the start of a word.
    await jumpField(page).fill('var')
    await expect(jumpLines(page).filter({ hasText: march(7) })).toHaveCount(1)
    await context.close()
  })

  test('treats a letter typed as one character or as a letter and a mark the same way', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    for (const typed of ['café', 'café', 'CAFÉ']) {
      await jumpField(page).fill(typed)
      await expect(jumpLines(page), typed).toHaveCount(1)
      await expect(jumpLines(page), typed).toContainText(march(10))
    }
    await context.close()
  })

  test('takes the first exact phrase and opens a deep match with context on both sides', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await findLines(page, 'pusula rota')
    await expect(jumpLines(page)).toHaveCount(1)
    await expect(jumpLines(page)).toContainText('Pusula rota ilk')
    await jumpLines(page).click()

    const conversation = page.getByRole('region', { name: 'Conversation' })
    await expect(conversation.locator('mark')).toHaveText(['Pusula', 'Pusula', 'rota'])
    await expect(conversation.getByText('Pusula rota ilk')).toBeInViewport()
    await expect(conversation.getByText('Pusula rota ikinci')).toBeVisible()
    await expect(conversation.getByText('Context 13', { exact: true })).toBeVisible()
    await expect(conversation.getByText('Context 0', { exact: true })).toHaveCount(0)
    await conversation.getByRole('button', { name: /earlier messages/i }).click()
    await expect(conversation.getByText('Context 0', { exact: true })).toBeVisible()
    // A second line of the memory on show is a new jump.
    await findLines(page, 'rota ikinci')
    await jumpLines(page).filter({ hasText: 'Mar 17, 2022' }).click()
    await expect(conversation.locator('mark')).toHaveText(['rota', 'ikinci'])
    await context.close()
  })

  test('words of a name, with a word of a line, find no line', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    await jumpField(page).fill('ışık tekneye Limon')

    await expect(nothing(page)).toBeVisible()
    await expect(jumpGroup(page, 'People')).toHaveCount(0)
    await context.close()
  })

  test('searches as the friend types without a request per letter, and keeps the words out of the address', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    const asked: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/rpc/search_memories')) asked.push(request.postData() ?? '')
    })
    await openJump(page)

    await jumpField(page).pressSequentially('tekneye', { delay: 30 })

    await expect(jumpLines(page)).toHaveCount(1)
    expect(asked).toHaveLength(1)
    expect(page.url()).not.toContain('tekneye')
    await jumpField(page).fill('tekneye gidiyoruz')
    await expect(jumpLines(page)).toHaveCount(1)
    expect(page.url()).not.toMatch(/tekneye|gidiyoruz|#/)
    // Clearing the box goes back to the years and the people.
    await jumpField(page).fill('')
    await expect(hint(page)).toBeVisible()
    await expect(jumpLines(page)).toHaveCount(0)
    await expect(jumpGroup(page, 'Years')).toBeVisible()
    await context.close()
  })

  test('a word of one or two letters, or of punctuation or emoji, waits for Enter, and the hint says so', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)
    await expect(jumpBox(page).getByText(/one or two letters/)).toBeVisible()
    const asked: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/rpc/search_memories')) asked.push(request.postData() ?? '')
    })

    for (const typed of ['ab', 'a b', '...', '😂😂😂', '!!!']) {
      await jumpField(page).fill('')
      await jumpField(page).pressSequentially(typed, { delay: 20 })
      await page.waitForTimeout(700)
      expect(asked, typed).toHaveLength(0)
    }
    await jumpField(page).fill('ye')
    await jumpField(page).press('Enter')
    await expect(jumpLines(page).first()).toBeVisible()
    expect(asked).toHaveLength(1)
    // A longer word beside a short one is searched as the friend pauses.
    await jumpField(page).fill('')
    await jumpField(page).pressSequentially('ye tekneye', { delay: 20 })
    await expect.poll(() => asked.length).toBe(2)
    await context.close()
  })

  test('uses the first eight words and says so', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    // The ninth word is in no line: it is not searched.
    await jumpField(page).fill('mandalina portakal limonata elmalı turta kayısı reçeli nane zzzyyy')

    await expect(jumpLines(page)).toHaveCount(1)
    await expect(jumpLines(page)).toContainText('Feb 2, 2018')
    await expect(jumpBox(page).getByText('Only the first 8 words were searched.')).toBeVisible()
    await jumpField(page).fill('mandalina portakal')
    await expect(jumpBox(page).getByText('Only the first 8 words were searched.')).toHaveCount(0)
    await context.close()
  })

  // The box cancels the search on its way when the friend searches again, so a cancelled request never
  // answers: this is what a friend sees, and all a browser test can say. (The answer of an old search could only
  // be told apart from a new one's by reaching into the box.)
  test('searching again while a search is on its way cancels the old one and shows only the new one', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    let calls = 0
    await page.route(/\/rpc\/search_memories/, async (route) => {
      if (++calls === 1) await new Promise((done) => setTimeout(done, 1500))
      await route.continue().catch(() => {})
    })
    const cancelled = page.waitForEvent('requestfailed', (request) => /search_memories/.test(request.url()))
    await openJump(page)

    await jumpField(page).fill('tekneye')
    await jumpField(page).press('Enter')
    await jumpField(page).fill('zzzyyy')
    await jumpField(page).press('Enter')
    await cancelled
    await expect(nothing(page)).toBeVisible()
    await expect(jumpLines(page)).toHaveCount(0)
    await expect(jumpField(page)).toHaveValue('zzzyyy')
    await context.close()
  })

  test('does not find what is not stored: a left-out sender’s text, or the line shown for a video or a voice message', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    // Çilek is left out of the made-up people file, so "Ben de çektim bir tane" was never saved.
    for (const typed of ['çektim', 'video', 'voice', 'document', 'not in the export']) {
      await searchFor(page, typed)
      await expect(nothing(page), typed).toBeVisible()
    }
    await context.close()
  })

  test('a line the owner hides is not found, and a comment on a hidden memory is not found', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    const address = (await (async () => {
      await findLines(page, 'zeytinlik')
      return jumpLines(page).first().getAttribute('href')
    })())!
    await jumpLines(page).first().click()
    await expect(stageDate(page)).toHaveText(/December 12, 2019/)
    const comment = `badem${Date.now().toString(36)} kokusu`
    await page.getByRole('textbox').fill(comment)
    await page.getByRole('button', { name: 'Add comment' }).click()
    await expect(page.getByText(comment, { exact: true })).toBeVisible()
    await findLines(page, 'badem')
    await expect(jumpLines(page)).toHaveCount(1)
    await page.keyboard.press('Escape')

    const listing = ownerCommand(['memory', address])
    expect(listing.status, listing.stderr).toBe(0)
    const code = listing.stdout.split('\n').find((line) => line.endsWith('zeytinlik kokusu geldi'))?.split(' ')[0]
    expect(code).toBeTruthy()
    expect(ownerCommand(['hide', address, code!, '--yes']).status).toBe(0)
    await openJump(page)
    await searchFor(page, 'zeytinlik')
    await expect(nothing(page)).toBeVisible()

    // The whole memory: its comment goes with it.
    expect(ownerCommand(['hide', address, '--yes']).status).toBe(0)
    await searchFor(page, 'badem')
    await expect(nothing(page)).toBeVisible()
    await context.close()
  })
})

test.describe('paging and failing, on a phone', () => {
  test('goes on past a hundred matches: more load going down the list, each once, newest first', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    const keys: string[] = []
    const ats: string[] = []
    page.on('response', async (response) => {
      if (!response.url().includes('/rpc/search_memories')) return
      for (const row of (await response.json()) as { key: string; local_at: string }[]) {
        keys.push(row.key)
        ats.push(row.local_at)
      }
    })
    await openJump(page)

    await jumpField(page).fill('kiyi yuruyusu')
    await expect(jumpLines(page).first()).toBeVisible()
    const body = jumpBox(page).locator('.jump-body')
    for (let i = 0; i < 80 && keys.length < 130; i += 1) {
      await body.evaluate((element) => element.scrollTo(0, element.scrollHeight))
      await page.waitForTimeout(150)
    }
    await expect.poll(() => keys.length).toBe(130)
    await expect(jumpLines(page)).toHaveCount(130)

    expect(new Set(keys).size).toBe(130)
    expect(ats).toEqual(ats.slice().sort().reverse())
    await context.close()
  })

  test('a name that is in many memories does not load page after page: the box offers to look further', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    let asked = 0
    page.on('request', (request) => { if (request.url().includes('/rpc/search_memories')) asked += 1 })
    await openJump(page)

    // Karpuz sent the photos of well over a hundred memories; no line has the name.
    await searchFor(page, 'karpuz')

    await expect(jumpGroup(page, 'People').getByRole('option', { name: 'Karpuz', exact: true })).toBeVisible()
    const further = jumpBox(page).getByRole('button', { name: 'Look in older memories' })
    await expect(further).toBeVisible()
    await expect(nothing(page)).toHaveCount(0)
    await page.waitForTimeout(1000)
    expect(asked).toBe(1)
    await further.click()
    await expect.poll(() => asked).toBe(2)
    await expect(further).toBeVisible()
    await context.close()
  })

  test('twenty are shown first, and the rest come as the friend goes down the list', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)

    await jumpField(page).fill('deniz')

    await expect(jumpLines(page)).toHaveCount(20)
    await jumpBox(page).locator('.jump-body').evaluate((element) => element.scrollTo(0, element.scrollHeight))
    await expect(jumpLines(page)).toHaveCount(30)
    await expect(jumpLines(page).last()).toContainText('May 1, 2021')
    await context.close()
  })

  test('says so when the search fails, and tries again; a failed next page keeps the results', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 390, 844)
    await openJump(page)
    await page.route(/\/rpc\/search_memories/, (route) => route.fulfill({ status: 500, json: { message: 'no' } }))

    await jumpField(page).fill('tekneye')

    await expect(jumpBox(page).getByRole('alert').getByText('Could not load')).toBeVisible()
    await page.unroute(/\/rpc\/search_memories/)
    await jumpBox(page).getByRole('button', { name: 'Try again' }).click()
    await expect(jumpLines(page)).toHaveCount(1)

    // The next page fails: the twenty stay, with the line and the button after them.
    await page.route(/\/rpc\/search_memories/, (route) => route.abort())
    await jumpField(page).fill('deniz')
    await expect(jumpBox(page).getByRole('alert')).toHaveCount(0)
    await page.unroute(/\/rpc\/search_memories/)
    await expect(jumpLines(page)).toHaveCount(20)
    await page.route(/\/rpc\/search_memories/, (route) => route.abort())
    await jumpBox(page).locator('.jump-body').evaluate((element) => element.scrollTo(0, element.scrollHeight))
    await expect(jumpBox(page).getByRole('alert').getByText('Could not load')).toBeVisible()
    await expect(jumpLines(page)).toHaveCount(20)
    await page.unroute(/\/rpc\/search_memories/)
    await jumpBox(page).getByRole('button', { name: 'Try again' }).click()
    await expect(jumpLines(page)).toHaveCount(30)
    await context.close()
  })

  test('a visitor gets nothing, and a session that has ended is shown the private page', async ({ browser }) => {
    const refused = await fetch(`${apiUrl}/rest/v1/rpc/search_memories_with_matches`, {
      method: 'POST',
      headers: { apikey: publishableKey, 'content-type': 'application/json' },
      body: JSON.stringify({ p_query: 'tekneye' }),
    })
    expect(refused.ok).toBe(false)

    const name = fruit('Limon')
    const { context, page } = await windowAt(browser, 390, 844, addPerson(name))
    await openJump(page)
    ownerCommand(['person', 'relink', '--name', name])

    await jumpField(page).fill('tekneye')
    await jumpField(page).press('Enter')

    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    await context.close()
  })

  test('the search function checks distinct query words, rejects a replaced session, and names the writer', async ({ page, request }) => {
    const name = fruit('Limon')
    await page.goto(addPerson(name))
    await expect(stageDate(page)).toBeVisible()
    const token = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!
      return JSON.parse(localStorage.getItem(key)!).access_token as string
    })
    const ask = async (words: string) => (await request.post(`${apiUrl}/rest/v1/rpc/search_memories_with_matches`, { headers: { apikey: publishableKey, authorization: `Bearer ${token}` }, data: { p_query: words } })).json()
    const found = await ask('tekneye')
    expect(found.length).toBe(1)
    expect(found[0].match).toMatchObject({ kind: 'message', by: 'Limon' })
    expect(Date.parse(found[0].match.at)).toBeGreaterThan(0)
    const split = await ask('pusula '.repeat(8) + 'context')
    expect(split).toHaveLength(1)
    expect(split[0].match).toBeNull()

    ownerCommand(['person', 'relink', '--name', name])

    expect(await ask('tekneye')).toEqual([])
    expect(await ask('a')).toEqual([])
  })
})

test.describe('the box never scrolls the page sideways, and is Turkish when the device is', () => {
  test('at 390, 900, 1440 and 1920 px, empty, with results, with nothing found', async ({ browser }) => {
    for (const width of [390, 900, 1440, 1920]) {
      const { context, page } = await windowAt(browser, width, 900)
      await openJump(page)
      await expectNoSidewaysScroll(page)
      await jumpField(page).fill('deniz')
      await expect(jumpLines(page).first()).toBeVisible()
      await expectNoSidewaysScroll(page)
      await jumpField(page).fill('zzzyyy')
      await expect(nothing(page)).toBeVisible()
      await expectNoSidewaysScroll(page)
      // The box is inside the window, and on a PC centred under the header.
      const card = (await jumpBox(page).boundingBox())!
      expect(card.x).toBeGreaterThanOrEqual(0)
      expect(card.x + card.width).toBeLessThanOrEqual(width)
      expect(card.y + card.height).toBeLessThanOrEqual(900)
      if (width >= 900) expect(Math.abs(card.x + card.width / 2 - width / 2)).toBeLessThan(2)
      await context.close()
    }
  })

  test('the labels, the groups, the nothing found line and the failure are Turkish', async ({ browser }) => {
    const { context, page } = await windowAt(browser, 1440, 900, addPerson(fruit('Karpuz')), 'tr-TR')
    await expect(jumpButton(page)).toHaveAccessibleName('Şuraya git…')
    await openJump(page)

    await expect(jumpBox(page).getByText(/Mesajlardan ya da yorumlardan/)).toBeVisible()
    await expect(jumpGroup(page, 'Yıllar')).toBeVisible()
    await expect(jumpGroup(page, 'Kişiler')).toBeVisible()
    await jumpField(page).fill('tekneye')
    await expect(jumpGroup(page, 'Satırlar ve yorumlar').getByRole('option')).toHaveCount(1)
    await jumpField(page).fill('temmuz 2023')
    await expect(jumpGroup(page, 'Aylar').getByRole('option', { name: /^Temmuz 2023/ })).toBeVisible()
    await jumpField(page).fill('zzzyyy')
    await expect(jumpBox(page).locator('strong', { hasText: 'Hiçbir şey bulunamadı' })).toBeVisible()
    await page.route(/\/rpc\/search_memories/, (route) => route.fulfill({ status: 500, json: { message: 'no' } }))
    await jumpField(page).fill('tekneye')
    await jumpField(page).press('Enter')
    await expect(jumpBox(page).getByRole('alert').getByRole('button', { name: 'Tekrar dene' })).toBeVisible()
    await context.close()
  })
})

// The pictures for the pull request, on the made-up chats: EVIDENCE=1 pnpm exec playwright test jump
// writes docs/evidence/jump-125-*.png.
for (const [where, width, height] of [['phone', 390, 844], ['desktop', 1440, 900]] as const) {
  for (const scheme of ['dark', 'light'] as const) {
    test(`pictures: ${where} ${scheme}`, async ({ browser }) => {
      test.skip(!process.env.EVIDENCE, 'only when the pictures are made')
      const { context, page } = await windowAt(browser, width, height, addPerson(fruit('Karpuz')), 'en-US', scheme)
      await openJump(page)
      await expect(jumpGroup(page, 'Years')).toBeVisible()
      await page.waitForTimeout(400)
      await page.screenshot({ path: `docs/evidence/jump-125-empty-${where}-${scheme}.png` })
      await jumpField(page).fill('tekneye')
      await expect(jumpLines(page)).toHaveCount(1)
      await page.waitForTimeout(400)
      await page.screenshot({ path: `docs/evidence/jump-125-results-${where}-${scheme}.png` })
      await context.close()
    })
  }
}
