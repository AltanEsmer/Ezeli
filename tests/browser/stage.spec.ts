// The stage as a friend uses it: one memory on one screen, in both themes. The data is what the real
// import saved (import.setup.ts): 15 July 2023 (one photo), 14 July 2023 (two photos), 5 March 2023
// (three) and 22 January 2023 (two, from the Discord chat). Things are found by role and name.
import { type Page, expect, test } from '@playwright/test'
import { addPerson, expectNoSidewaysScroll, fruit, keepButton, leaveStage, newer, older, openStage, openWide, settled, stageDate, stagePhoto, stepTo } from './support.ts'

const NEWEST = 'Saturday, July 15, 2023'
const SECOND = 'Friday, July 14, 2023'
const talk = (page: Page) => page.getByRole('region', { name: 'Conversation' })
const comments = (page: Page) => page.getByRole('region', { name: 'Comments' })
const field = (page: Page) => page.getByRole('textbox', { name: 'Add your note' })
const thumbs = (page: Page) => page.getByRole('group', { name: 'Photos' }).getByRole('button')
const path = (page: Page) => page.evaluate(() => location.pathname)

test.describe('on a phone', () => {
  test('the root address opens the newest memory, a memory address opens that memory, a missing one shows the missing page', async ({ page }) => {
    await openStage(page)
    await expect(stageDate(page)).toHaveText(NEWEST)
    expect(await path(page)).toBe('/')

    await older(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    await expect(page).toHaveURL(/\/m\/[0-9a-f]{32}$/)
    const address = page.url()
    await page.goto('/')
    await expect(stageDate(page)).toHaveText(NEWEST)
    await page.goto(address)
    await expect(stageDate(page)).toHaveText(SECOND)

    await page.goto(`/m/${'0'.repeat(32)}`)
    await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
    await expect(stageDate(page)).toHaveCount(1)
    await expect(older(page)).toHaveCount(0)

    // An address that cannot be read is the same missing page, not an endless wait.
    await page.goto(address)
    await expect(stageDate(page)).toHaveText(SECOND)
    await page.evaluate(() => {
      history.pushState(null, '', '/m/%E0%A4%A')
      dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
    await expect(older(page)).toHaveCount(0)
  })

  test('the photo is edge to edge under a 64 px header, and older and newer are buttons in a row at the bottom, not beside the photo', async ({ page }) => {
    await openStage(page)

    expect((await page.getByRole('banner').boundingBox())!.height).toBe(64)
    const photo = (await stagePhoto(page).boundingBox())!
    expect([photo.x, photo.width]).toEqual([0, 390])
    const [back, forward] = [(await older(page).boundingBox())!, (await newer(page).boundingBox())!]
    // One row, side by side, in the top row of the strip at the foot of the window, and under the photo.
    expect(back.y).toBe(forward.y)
    expect(back.x + back.width).toBeLessThanOrEqual(forward.x)
    expect(back.y).toBeGreaterThan(844 - 164)
    expect(back.y).toBeGreaterThan(photo.y + photo.height)
    await expect(newer(page)).toBeDisabled()
    await expect(older(page)).toBeEnabled()
    await expectNoSidewaysScroll(page)
  })

  test('older and newer step through the memories, are disabled at the ends, and Back leaves the stage', async ({ page }) => {
    await page.goto(addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    await leaveStage(page)
    await page.getByRole('link', { name: 'Ezeli' }).click()
    await expect(stageDate(page)).toHaveText(NEWEST)

    await older(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    await older(page).click()
    await expect(stageDate(page)).toHaveText('Sunday, March 5, 2023')
    await newer(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    await stepTo(page, 'Sunday, January 22, 2023')
    await expect(older(page)).toBeDisabled()
    await expect(newer(page)).toBeEnabled()

    // Stepping replaced the history entry, so one Back goes to where the stage was entered from.
    await page.goBack()
    await expect(page).toHaveURL(/\/who-said-it$/)
    expect(await path(page)).toBe('/who-said-it')
  })

  test('a press of Older while the next memory is still on its way is not lost', async ({ page }) => {
    await openStage(page)
    await expect(stageDate(page)).toHaveText(NEWEST)
    await expect(older(page)).toBeEnabled()
    // Every memory now takes a while to come. The first step is to one fetched ahead; the second
    // waits for its memory, and the third is pressed during that wait.
    await page.route(/\/rpc\/memory_detail/, async (route) => {
      await new Promise((done) => setTimeout(done, 500))
      await route.continue()
    })
    await older(page).click()
    await older(page).click()
    await older(page).click()
    await expect(stageDate(page)).toHaveText('Sunday, January 22, 2023')
  })

  test('a memory with several photos has small ones along the photo; one shows its photo, the photo opens full screen, Back closes it', async ({ page }) => {
    await openStage(page)
    await older(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    await expect(thumbs(page)).toHaveCount(2)
    await expect(thumbs(page).first()).toHaveAttribute('aria-pressed', 'true')
    const memory = page.url()
    const first = await stagePhoto(page).locator('img').getAttribute('src')

    await thumbs(page).nth(1).click()
    await expect(thumbs(page).nth(1)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('figure').getByText('2 / 2')).toBeVisible()
    expect(await stagePhoto(page).locator('img').getAttribute('src')).not.toBe(first)
    // The sender of the photo on show is named, with the time.
    await expect(page.getByRole('figure').getByText(/^(Limon|Karpuz), \d\d:\d\d$/)).toBeVisible()

    await stagePhoto(page).click()
    const viewer = page.getByRole('dialog', { name: 'Photo' })
    await expect(viewer.getByText('2 / 2')).toBeVisible()
    await page.goBack()
    await expect(viewer).toHaveCount(0)
    expect(page.url()).toBe(memory)
    await expect(stageDate(page)).toHaveText(SECOND)
  })

  test('a memory of one photo has no small ones', async ({ page }) => {
    await openStage(page)

    await expect(thumbs(page)).toHaveCount(0)
    await expect(page.getByRole('figure').getByText(/ \/ /)).toHaveCount(0)
  })

  test('in Turkish the buttons and the name of the stepping row are Turkish', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR' })
    const page = await context.newPage()
    await openStage(page)

    await expect(page.getByRole('navigation', { name: 'Anılar arasında gez' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Daha eski anı' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Daha yeni anı' })).toBeDisabled()
    await context.close()
  })
})

test.describe('on a PC', () => {
  test('is two columns in the ratio 1.2 to 0.8, 88 px apart and 64 px from the sides, under a 72 px header', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toHaveText(NEWEST)

    const header = (await page.getByRole('banner').boundingBox())!
    expect(header.height).toBe(72)
    // 1440 - 2 x 64 - 88 = 1224, shared 1.2 to 0.8: 734.4 on the left, 489.6 on the right.
    const column = (await comments(page).boundingBox())!
    expect(column.x).toBeCloseTo(64 + 734.4 + 88, 0)
    expect(column.width).toBeCloseTo(489.6, 0)
    expect(column.x + column.width).toBeCloseTo(1440 - 64, 0)
    const arrow = (await older(page).boundingBox())!
    expect(arrow.x).toBeCloseTo(64 - 24, 0)
    await context.close()
  })

  test('shows the photo whole, in its own shape, inside the left column', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toHaveText(NEWEST)

    for (const [date, index] of [[NEWEST, 0], [SECOND, 0], [SECOND, 1]] as const) {
      if ((await stageDate(page).textContent()) !== date) await older(page).click()
      await expect(stageDate(page)).toHaveText(date)
      if (index) await thumbs(page).nth(index).click()
      await settled(page)
      const picture = stagePhoto(page).locator('img')
      await expect(picture).toHaveJSProperty('complete', true)
      const box = (await picture.boundingBox())!
      const shape = await picture.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight)
      expect(box.width / box.height).toBeCloseTo(shape, 1)
      // It fills its box (nothing is cropped) and stays between the arrows.
      expect(await picture.evaluate((img) => getComputedStyle(img).objectFit)).toBe('contain')
      expect(box.x).toBeGreaterThanOrEqual(64 + 48 - 1)
      expect(box.x + box.width).toBeLessThanOrEqual(64 + 734.4 - 48 + 1)
    }
    await context.close()
  })

  test('the conversation and the comments are on panels that are visibly apart from the page, and the comment row is at the foot of the column', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toHaveText(NEWEST)

    const colour = (locator: ReturnType<Page['getByRole']>) => locator.evaluate((element) => getComputedStyle(element).backgroundColor)
    const background = await page.evaluate(() => getComputedStyle(document.querySelector('main:not([hidden])')!.parentElement!).backgroundColor)
    expect(await colour(talk(page))).not.toBe(background)
    expect(await colour(comments(page))).not.toBe(background)
    const panels = [(await talk(page).boundingBox())!, (await comments(page).boundingBox())!]
    expect(panels[0]!.y + panels[0]!.height).toBeLessThanOrEqual(panels[1]!.y)
    const row = (await field(page).boundingBox())!
    // At the bottom of the column, under the panels, level with the column's left edge.
    expect(row.y).toBeGreaterThan(panels[1]!.y + panels[1]!.height)
    // Above the 212 px strip: the field's line, then Keep and What if (the column is too narrow for one line).
    const foot = (await keepButton(page).boundingBox())!
    expect(foot.y).toBeGreaterThan(row.y + row.height)
    expect(foot.y + foot.height).toBeGreaterThan(900 - 212 - 40)
    expect(foot.y + foot.height).toBeLessThanOrEqual(900 - 212)
    expect(row.x).toBeCloseTo(panels[0]!.x, 0)
    await context.close()
  })

  test('the comment actions fit in two rows at the narrowest desktop width in both languages', async ({ browser }) => {
    for (const locale of ['en-US', 'tr-TR']) {
      const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { locale, viewport: { width: 900, height: 600 } })
      try {
        const keep = keepButton(page)
        await keep.click()
        await expect(keep).toHaveText(/Kept|Saklandı/)
        const whatIf = page.getByRole('button', { name: /^(What if\?|Ya öyle olsaydı\?)$/ })
        const expand = page.getByRole('button', { name: /^(Expand comments|Yorumları genişlet)$/ })
        const send = page.getByRole('button', { name: /^(Add comment|Yorum ekle)$/ })
        const box = (await keep.boundingBox())!
        expect((await whatIf.boundingBox())!.y).toBeCloseTo(box.y, 0)
        const composerRow = (await send.boundingBox())!
        expect((await expand.boundingBox())!.y).toBeCloseTo(composerRow.y, 0)
        expect(box.y).toBeGreaterThanOrEqual(composerRow.y + composerRow.height)
      } finally {
        await context.close()
      }
    }
  })

  test('the arrows are 48 px round buttons that stay in the same place when the memory changes, and are disabled at the ends', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toHaveText(NEWEST)
    await expect(newer(page)).toBeDisabled()
    const places = async () => [(await older(page).boundingBox())!, (await newer(page).boundingBox())!]
    const [before, after] = await places()
    expect([before!.width, before!.height, after!.width, after!.height]).toEqual([48, 48, 48, 48])

    // To a memory whose photo has another shape, and back.
    await older(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    await expect(newer(page)).toBeEnabled()
    await stepTo(page, 'Sunday, January 22, 2023')
    await expect(older(page)).toBeDisabled()
    expect(await places()).toEqual([before, after])
    await context.close()
  })

  test('the left and right arrow keys step older and newer, and do nothing while a field has the focus or a dialog is open', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toHaveText(NEWEST)

    await page.keyboard.press('ArrowRight')
    await expect(stageDate(page)).toHaveText(NEWEST)
    await page.keyboard.press('ArrowLeft')
    await expect(stageDate(page)).toHaveText(SECOND)
    await page.keyboard.press('ArrowLeft')
    await expect(stageDate(page)).toHaveText('Sunday, March 5, 2023')
    await page.keyboard.press('ArrowRight')
    await expect(stageDate(page)).toHaveText(SECOND)
    // With a modifier held the keys belong to the browser.
    await page.keyboard.press('Alt+ArrowLeft')
    await page.keyboard.press('Shift+ArrowLeft')
    await expect(stageDate(page)).toHaveText(SECOND)

    await field(page).click()
    await page.keyboard.press('ArrowLeft')
    await expect(stageDate(page)).toHaveText(SECOND)
    await field(page).blur()

    await page.getByRole('button', { name: /^Menu/ }).click()
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(stageDate(page)).toHaveText(SECOND)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden()

    // Full screen the keys move between photos and leave the memory alone.
    await stagePhoto(page).click()
    const viewer = page.getByRole('dialog', { name: 'Photo' })
    await expect(viewer.getByText('1 / 2')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(viewer.getByText('2 / 2')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(viewer).toHaveCount(0)
    await expect(stageDate(page)).toHaveText(SECOND)
    await context.close()
  })

  test('the next and the previous memory are fetched ahead, so a step makes no new request', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    const asked: string[] = []
    const photos: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/rpc/memory_detail')) asked.push(request.postDataJSON().p_key)
      if (/-view\.webp\?token=/.test(request.url())) photos.push(request.url())
    })
    await page.reload()
    await expect(stageDate(page)).toHaveText(NEWEST)
    // The memory on show, its older neighbour (the newest has no newer one), and both first photos.
    await expect.poll(() => new Set(asked).size).toBe(2)
    await expect.poll(() => photos.length).toBeGreaterThanOrEqual(2)

    await older(page).click()
    await expect(stageDate(page)).toHaveText(SECOND)
    const key = decodeURIComponent(page.url().split('/m/')[1]!)
    expect(asked.filter((each) => each === key)).toHaveLength(1)
    await context.close()
  })

  test('a step slides the memory in from the side of travel in about 400 ms; with less motion nothing slides', async ({ browser }) => {
    const slide = async (reducedMotion: 'reduce' | 'no-preference') => {
      const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { reducedMotion })
      await expect(stageDate(page)).toHaveText(NEWEST)
      await page.evaluate(() => {
        const seen: { name: string; duration: number; from: string }[] = []
        ;(window as unknown as { seen: typeof seen }).seen = seen
        document.addEventListener('animationstart', (event) => {
          const style = getComputedStyle(event.target as Element)
          seen.push({ name: (event as AnimationEvent).animationName, duration: parseFloat(style.animationDuration) * 1000, from: style.getPropertyValue('--dx') })
        }, true)
      })
      await older(page).click()
      await expect(stageDate(page)).toHaveText(SECOND)
      await page.waitForTimeout(500)
      await newer(page).click()
      await expect(stageDate(page)).toHaveText(NEWEST)
      await page.waitForTimeout(500)
      const seen = await page.evaluate(() => (window as unknown as { seen: { name: string; duration: number; from: string }[] }).seen)
      await context.close()
      return seen.filter((each) => each.name === 'slide-in')
    }

    const moving = await slide('no-preference')
    // Older comes in from the left (-1), newer from the right (1), each in 400 ms.
    expect(moving.map((each) => [each.duration, each.from.trim()])).toEqual([[400, '-1'], [400, '1']])
    expect(await slide('reduce')).toEqual([])
  })

  test('Back leaves the stage after any number of steps, the full-screen photo is one Back step, and Ezeli goes to the newest', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    await page.goto('/who-said-it')
    await expect(page).toHaveURL(/\/who-said-it$/)
    await page.getByRole('link', { name: 'Ezeli' }).click()
    await expect(stageDate(page)).toHaveText(NEWEST)
    await older(page).click()
    await older(page).click()
    await expect(stageDate(page)).toHaveText('Sunday, March 5, 2023')

    await stagePhoto(page).click()
    await expect(page.getByRole('dialog', { name: 'Photo' })).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('dialog', { name: 'Photo' })).toHaveCount(0)
    await expect(stageDate(page)).toHaveText('Sunday, March 5, 2023')

    await page.getByRole('link', { name: 'Ezeli' }).click()
    await expect(stageDate(page)).toHaveText(NEWEST)
    expect(await path(page)).toBe('/')
    await page.goBack()
    await expect(stageDate(page)).toHaveText('Sunday, March 5, 2023')
    await page.goBack()
    await expect(page).toHaveURL(/\/who-said-it$/)
    await context.close()
  })

  test('uses Inter, packaged with the app, in three weights, and asks no other site for anything', async ({ browser }) => {
    const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
    await expect(stageDate(page)).toBeVisible()
    const hosts = new Set<string>()
    page.on('request', (request) => hosts.add(new URL(request.url()).hostname))
    await page.reload()
    await expect(stageDate(page)).toHaveText(NEWEST)

    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      return ['400', '500', '600'].map((weight) => document.fonts.check(`${weight} 16px Inter`))
    })
    expect(loaded).toEqual([true, true, true])
    expect(await stageDate(page).evaluate((element) => getComputedStyle(element).fontFamily)).toMatch(/^Inter/)
    expect([...hosts]).toEqual(['127.0.0.1'])
    await context.close()
  })

  for (const width of [900, 1440, 1920]) {
    test(`does not scroll sideways at ${width} px`, async ({ browser }) => {
      const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')), { width })
      await expect(stageDate(page)).toHaveText(NEWEST)
      await expectNoSidewaysScroll(page)
      await older(page).click()
      await expect(stageDate(page)).toHaveText(SECOND)
      await expectNoSidewaysScroll(page)
      await context.close()
    })
  }
})
