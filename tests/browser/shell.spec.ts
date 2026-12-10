// The look's ground: the header, the menu, the small pages, language marks, motion, and the two sizes.
// Phone size is the default of the setup; a wide window comes from openWide (support.ts).
import { type Page, expect, test } from '@playwright/test'
import { addPerson, expectNoSidewaysScroll, fruit, leaveStage, older, openWide, stageDate } from './support.ts'

const bar = (page: Page) => page.getByRole('navigation', { name: /^(Pages|Sayfalar)$/ })
const path = (page: Page) => page.evaluate(() => location.pathname)

async function signedIn(page: Page, name = fruit('Karpuz'), options: { owner?: boolean } = {}) {
  await page.goto(addPerson(name, options))
  await expect(stageDate(page)).toBeVisible()
  return name
}

test.describe('on a phone', () => {
  test('the header is 64 px high with a line under it, and holds Ezeli, the jump button and the menu button', async ({ page }) => {
    await signedIn(page)

    const header = page.getByRole('banner')
    const box = (await header.boundingBox())!
    expect(box.height).toBe(64)
    expect(await header.evaluate((element) => getComputedStyle(element).borderBottomWidth)).toBe('1px')
    await expect(bar(page).getByRole('link', { name: 'Ezeli' })).toBeVisible()
    await expect(bar(page).getByRole('button', { name: 'Jump to…' })).toBeVisible()
    await expect(bar(page).getByRole('button', { name: /^Menu/ })).toBeVisible()

    await leaveStage(page)
    await bar(page).getByRole('link', { name: 'Ezeli' }).click()
    await expect(stageDate(page)).toBeVisible()
    expect(await path(page)).toBe('/')
  })

  test('the stage keeps the header and nothing on it scrolls sideways', async ({ page }) => {
    await signedIn(page)

    await expect(bar(page)).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('the menu holds the name, the owner mark, the language switch and sign-out; Tab stays inside it and Escape closes it', async ({ page }) => {
    const name = await signedIn(page, fruit('İncir'), { owner: true })
    await page.getByRole('button', { name: /^Menu/ }).click()
    const menu = page.getByRole('dialog', { name: 'Menu' })

    await expect(menu.getByText(name)).toBeVisible()
    await expect(menu.getByText('Owner', { exact: true })).toBeVisible()
    await expect(menu.getByRole('button', { name: 'Türkçe' })).toBeVisible()
    await expect(menu.getByRole('button', { name: 'Sign out on this device' })).toBeVisible()
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab')
      expect(await menu.evaluate((element) => element.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(page.getByRole('button', { name: /^Menu/ })).toBeFocused()
  })

  test('closing the menu twice in a row does not close it again when it is opened right after', async ({ page }) => {
    await signedIn(page)
    const menu = page.getByRole('dialog', { name: 'Menu' })
    await page.getByRole('button', { name: /^Menu/ }).click()
    await expect(menu).toBeVisible()

    // The second Escape comes while the menu is still fading out.
    await page.keyboard.press('Escape')
    await page.waitForTimeout(100)
    await page.keyboard.press('Escape')
    await expect.poll(() => menu.count(), { intervals: [10] }).toBe(0)
    await page.getByRole('button', { name: /^Menu/ }).click()

    // Past the moment the second Escape would have closed it.
    await page.waitForTimeout(300)
    await expect(menu).toBeVisible()
  })

  test('the private page, the bad-link page and the failed page are a name, a heading and a short paragraph', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    await expect(page.getByText('Ezeli', { exact: true })).toBeVisible()
    await expect(page.getByRole('button')).toHaveCount(0)
    await expect(bar(page)).toHaveCount(0)
    await expectNoSidewaysScroll(page)

    await page.goto(`/#k=${'0'.repeat(16)}.${'0'.repeat(64)}`)
    await expect(page.getByRole('heading', { name: 'This link does not work' })).toBeVisible()
    await expect(page.getByRole('button')).toHaveCount(0)

    await page.route('**/auth/v1/token*', (route) => route.abort('connectionfailed'))
    await page.goto(addPerson(fruit('Limon')))
    await expect(page.getByRole('heading', { name: 'Could not load' })).toBeVisible()
    await expect(page.getByRole('button')).toHaveCount(1)
  })

  test('a loading screen shows nothing', async ({ page }) => {
    await page.route('**/auth/v1/token*', () => {})
    await page.goto(addPerson(fruit('Limon')))

    await expect(page.getByRole('main', { name: 'Loading' })).toBeAttached()
    await expect(page.locator('body')).toHaveText('')
  })

  test('the page carries the language of the labels, and a name is marked as Turkish', async ({ browser }) => {
    for (const [locale, lang, menu] of [['tr-TR', 'tr', 'Menü'], ['en-US', 'en', 'Menu']] as const) {
      const context = await browser.newContext({ locale, viewport: { width: 390, height: 844 } })
      const page = await context.newPage()
      const name = fruit('Çilek')
      await page.goto(addPerson(name))
      await expect(stageDate(page)).toBeVisible()

      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await page.getByRole('button', { name: new RegExp(`^${menu}`) }).click()
      await expect(page.getByRole('dialog').getByText(name)).toHaveAttribute('lang', 'tr')
      await context.close()
    }
  })

  test('a screen change is a fade of at most 200 ms, and with less motion there is none', async ({ browser }) => {
    const watch = async (reducedMotion: 'reduce' | 'no-preference') => {
      const context = await browser.newContext({ reducedMotion, viewport: { width: 390, height: 844 } })
      const page = await context.newPage()
      await signedIn(page)
      await page.evaluate(() => {
        const seen: number[] = []
        ;(window as unknown as { seen: number[] }).seen = seen
        document.addEventListener('animationstart', (event) => seen.push(parseFloat(getComputedStyle(event.target as Element).animationDuration) * 1000), true)
      })
      await leaveStage(page)
      await page.waitForTimeout(400)
      const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen)
      await context.close()
      return seen
    }

    const fades = await watch('no-preference')
    expect(fades.length).toBeGreaterThan(0)
    expect(Math.max(...fades)).toBeLessThanOrEqual(200)
    expect(await watch('reduce')).toEqual([])
  })

  test('every control shows when it has the keyboard focus', async ({ page }) => {
    await signedIn(page)
    await page.keyboard.press('Tab')

    const outline = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement!)
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) }
    })
    expect(outline.style).not.toBe('none')
    expect(outline.width).toBeGreaterThan(0)
  })

  test('the stage has the dark colours when the device is dark and the light colours when it is light', async ({ browser }) => {
    const link = addPerson(fruit('Karpuz'))
    const backgrounds: string[] = []
    for (const colorScheme of ['dark', 'light'] as const) {
      const context = await browser.newContext({ colorScheme, viewport: { width: 390, height: 844 } })
      const page = await context.newPage()
      await page.goto(link)
      await expect(stageDate(page)).toBeVisible()
      // The page behind the stage, and a panel on it (the conversation).
      backgrounds.push(await page.evaluate(() => getComputedStyle(document.querySelector('main')!.parentElement!).backgroundColor))
      backgrounds.push(await page.getByRole('region', { name: 'Conversation' }).evaluate((element) => getComputedStyle(element).backgroundColor))
      await context.close()
    }

    expect(backgrounds).toEqual(['rgb(8, 9, 10)', 'rgb(22, 23, 26)', 'rgb(247, 248, 248)', 'rgb(238, 239, 241)'])
  })
})

test.describe('in a wide window', () => {
  test('the header is 72 px high with a line under it, and Ezeli leads back to the stage', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()

    const box = (await page.getByRole('banner').boundingBox())!
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, 1440, 72])
    expect(await page.getByRole('banner').evaluate((element) => getComputedStyle(element).borderBottomWidth)).toBe('1px')
    await leaveStage(page)
    await bar(page).getByRole('link', { name: 'Ezeli' }).click()
    await expect(stageDate(page)).toBeVisible()
    expect(await path(page)).toBe('/')
    await context.close()
  })

  test('the person\'s name opens the menu under the header, and the header stays on a memory', async ({ browser }) => {
    const name = fruit('Limon')
    const { context, page } = await openWide(browser, addPerson(name))
    await expect(stageDate(page)).toBeVisible()

    const me = bar(page).getByRole('button', { name: /^Menu/ })
    await expect(me).toContainText(name)
    await me.click()
    const menu = page.getByRole('dialog', { name: 'Menu' })
    await expect(menu.getByText(name)).toBeVisible()
    // It opens under the header, at the right, level with the name.
    await expect(async () => {
      const card = (await menu.boundingBox())!
      const where = (await me.boundingBox())!
      expect(card.y).toBeGreaterThanOrEqual(72)
      expect(card.x + card.width).toBeGreaterThan(where.x)
      expect(card.x + card.width).toBeLessThanOrEqual(1440 - 56)
    }).toPass()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()

    await older(page).click()
    await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')
    await expect(bar(page).getByRole('button', { name: 'Jump to…' })).toBeVisible()
    await context.close()
  })

  test('the labels of the header are Turkish when the device is', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Çilek')), { locale: 'tr-TR' })
    await expect(stageDate(page)).toBeVisible()
    await expect(bar(page).getByRole('button', { name: 'Şuraya git…' })).toBeVisible()
    await context.close()
  })

  test('one pixel under 900 px the header is the 64 px one and the menu says Menu', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width: 899 })
    await expect(stageDate(page)).toBeVisible()
    expect((await page.getByRole('banner').boundingBox())!.height).toBe(64)
    expect(await bar(page).getByRole('button', { name: /^Menu/ }).innerText()).toBe('Menu')
    await context.close()
  })
})

// The header is the spec's four parts: the name Ezeli, the line saying what is on show, the jump button with its key
// hint, and the person's name (which opens the menu). A phone has no room for the line, the hint and the name.
test.describe('the header parts', () => {
  const parts = (page: Page) => page.evaluate(() => {
    const visible = (element: Element | null) => !!element && (element as HTMLElement).offsetParent !== null
    const nav = document.querySelector('header nav')!
    const jump = nav.querySelector('button[aria-haspopup="dialog"]')
    return {
      brand: nav.querySelector('a')?.textContent?.trim(),
      line: visible(document.querySelector('header .line')) ? document.querySelector('header .line')!.textContent : null,
      hint: visible(nav.querySelector('kbd')) ? nav.querySelector('kbd')!.textContent : null,
      jumpWords: visible(jump) ? (jump as HTMLElement).innerText.trim() : null,
      menu: ([...nav.querySelectorAll('button')].at(-1) as HTMLElement).innerText.trim(),
      right: [...nav.querySelectorAll('a, button')].filter(visible).map((each) => Math.round(each.getBoundingClientRect().right)),
    }
  })

  test('at 1440 px: the name, the line, the jump button with its key hint and the person’s name', async ({ browser }) => {
    const name = fruit('Karpuz')
    const { context, page } = await openWide(browser, addPerson(name))
    await expect(stageDate(page)).toBeVisible()
    await expect(page.locator('header .line')).toHaveText(/^[\d,]+ memories since [A-Z][a-z]+ \d{4}$/)
    const header = await parts(page)
    expect(header.brand).toBe('Ezeli')
    expect(header.hint).toBe('/')
    expect(header.jumpWords).toContain('Jump to…')
    expect(header.menu).toContain(name)
    await context.close()
  })

  test('at 390 px: the name, the jump sign and the word Menu; no line, no key hint, no person’s name', async ({ page }) => {
    const name = await signedIn(page)
    await expect(bar(page).getByRole('button', { name: /^Menu/ })).toBeVisible()
    const header = await parts(page)
    expect(header).toMatchObject({ brand: 'Ezeli', line: null, hint: null, menu: 'Menu' })
    expect(header.menu).not.toContain(name)
    expect(header.jumpWords).toBe('')
  })
})
