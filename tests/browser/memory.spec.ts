// One memory as a friend sees it. The data is what the real import saved (import.setup.ts: the
// Kaş Tatili and Mart Gezisi chats) plus one more chat imported here, whose memory is the newest:
// 2 September 2023, two photos, links, a video, a voice message and a document (memory.setup.ts).
import { type Page, expect, test } from '@playwright/test'
import { addPerson, apiUrl, crumbs, dots, fruit, leaveStage, newer, older, openStage, ownerCommand, publishableKey, stageDate, stagePhoto, stepTo } from './support.ts'

const address = /\/m\/[0-9a-f]{32}$/
const CHAT = 'Gezi Notları'

// The access token the app keeps on this device.
const accessToken = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))!
    return JSON.parse(localStorage.getItem(key)!).access_token as string
  })

const heading = stageDate

async function signIn(page: Page) {
  await openStage(page)
}

// Signs in; the stage opens on the newest memory (2 September).
async function openNewest(page: Page) {
  await openStage(page)
  await expect(heading(page)).toHaveText('Saturday, September 2, 2023')
}

// The newest memory at its own address: one step older and back replaces the root address with it.
async function newestAddress(page: Page) {
  await older(page).click()
  await expect(heading(page)).toHaveText('Saturday, July 15, 2023')
  await newer(page).click()
  await expect(heading(page)).toHaveText('Saturday, September 2, 2023')
  return page.url()
}

// Enters the stage from another page, so that one Back leaves it.
async function openStageFromSearch(page: Page) {
  await openStage(page)
  await leaveStage(page)
  await page.getByRole('link', { name: 'Ezeli' }).click()
  await expect(heading(page)).toHaveText('Saturday, September 2, 2023')
}

test.describe('a friend on a memory', () => {
  test('reads Android\'s "media omitted" as a line saying the media is not in the export', async ({ page }) => {
    await signIn(page)
    await stepTo(page, 'Saturday, August 3, 2019')

    const talk = page.getByRole('region', { name: 'Conversation' })
    await expect(talk.getByText('Media (not in the export)', { exact: true })).toBeVisible()
    await expect(talk.getByText('Document', { exact: true })).toBeVisible()
  })

  test('opens on the newest and, one step on, at its own address; sees the date, the chat, one photo large and the others as small ones', async ({ page }) => {
    await openNewest(page)

    await expect(page).toHaveURL(/\/$/)
    expect(await newestAddress(page)).toMatch(address)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Saturday, September 2, 2023')
    await expect(page.getByText(CHAT, { exact: true })).toBeVisible()
    // One photo is on the stage, the large version of the first.
    const stage = stagePhoto(page).locator('img')
    await expect(stage).toHaveCount(1)
    await expect(stage).toHaveJSProperty('complete', true)
    expect(await stage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    expect(await stage.getAttribute('src')).toMatch(/-view\.webp\?token=/)
    expect((await stage.boundingBox())!.width).toBeGreaterThan(280)
    // Both photos are squares under it, the small versions.
    const squares = page.getByRole('group', { name: 'Photos' }).getByRole('button')
    await expect(squares).toHaveCount(2)
    for (const square of await squares.all()) {
      const photo = square.locator('img')
      await expect(photo).toHaveJSProperty('complete', true)
      expect(await photo.getAttribute('src')).toMatch(/-thumb\.webp\?token=/)
      const box = (await square.boundingBox())!
      expect(box.width).toBeCloseTo(box.height, 1)
    }
  })

  test('reads the conversation by sender, with the time in the chat\'s zone wherever the reader is', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Pacific/Kiritimati' })
    const page = await context.newPage()
    await openNewest(page)

    const talk = page.getByRole('region', { name: 'Conversation' })
    // Messages of one sender in a row sit under one name.
    await expect(talk.getByRole('heading', { level: 4 })).toHaveText(['Limon', 'Karpuz', 'Fıstık', 'Limon', 'Karpuz', 'Fıstık'])
    await expect(talk.getByText('17:55', { exact: true })).toBeVisible()
    await expect(talk.getByText('18:20', { exact: true })).toBeVisible()
    await expect(talk.getByText('Rota burada')).toBeVisible()
    // Written text stays text, never markup.
    await expect(talk.getByText('Tam <b>burası</b>', { exact: false })).toBeVisible()
    await expect(talk.locator('b')).toHaveCount(0)
    // A video, a voice message and a document are one short line each.
    await expect(talk.getByText('Video', { exact: true })).toBeVisible()
    await expect(talk.getByText('Voice message', { exact: true })).toBeVisible()
    await expect(talk.getByText('Document', { exact: true })).toBeVisible()
    // The photos sent in the chat are shown small where they were sent.
    await expect(talk.locator('img')).toHaveCount(2)
    await context.close()
  })

  test('can tap real web addresses, which open safely in a new tab, and nothing else', async ({ page }) => {
    await openNewest(page)

    // The words of the messages; the names above them are links to the people.
    const links = page.getByRole('region', { name: 'Conversation' }).getByRole('paragraph').getByRole('link')
    await expect(links).toHaveCount(3)
    await expect(links).toHaveText(['https://example.com/rota?gun=2', 'www.example.org/kas', 'https://example.com/yer'])
    expect(await links.evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))).toEqual([
      'https://example.com/rota?gun=2',
      'https://www.example.org/kas',
      'https://example.com/yer',
    ])
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('target', '_blank')
      expect(await link.getAttribute('rel')).toContain('noopener')
      expect(await link.getAttribute('rel')).toContain('noreferrer')
    }
  })

  test('the full-screen photo stays open when it is opened right after two popups were closed', async ({ page }) => {
    await openNewest(page)
    const closes = async (name: string) => {
      await page.getByRole('button', { name }).click()
      await expect(page.getByRole('dialog', { name })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog', { name })).toHaveCount(0)
    }

    // Each closing layer starts the fade of the full-screen photo; the first one's timer must not outlive the second.
    await closes('Ask Ezeli')
    await closes('Add memory')
    await stagePhoto(page).click()

    const viewer = page.getByRole('dialog', { name: 'Photo' })
    await expect(viewer).toBeVisible()
    await page.waitForTimeout(500) // longer than the fade of a closing layer, which used to take the photo with it
    await expect(viewer).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(viewer).toHaveCount(0)
  })

  test('opens a photo full screen, moves between photos with buttons, keys and a swipe, and closes it', async ({ page }) => {
    await openNewest(page)

    await stagePhoto(page).click()
    const viewer = page.getByRole('dialog', { name: 'Photo' })
    await expect(viewer).toBeVisible()
    await expect(viewer.getByText('1 / 2')).toBeVisible()
    await expect(viewer.getByRole('button', { name: 'Previous photo' })).toBeDisabled()

    await viewer.getByRole('button', { name: 'Next photo' }).click()
    await expect(viewer.getByText('2 / 2')).toBeVisible()
    await expect(viewer.getByRole('button', { name: 'Next photo' })).toBeDisabled()
    await page.keyboard.press('ArrowLeft')
    await expect(viewer.getByText('1 / 2')).toBeVisible()

    // The strip has stopped sliding back, then a real swipe with a finger, from right to left: the next photo.
    await expect.poll(() => viewer.getByRole('list', { name: 'Photos' }).evaluate((box) => box.scrollLeft)).toBe(0)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 400 }] })
    await touch('touchStart', 330)
    for (let x = 300; x >= 60; x -= 30) {
      await touch('touchMove', x)
      await page.waitForTimeout(16)
    }
    await touch('touchEnd', 60)
    await expect(viewer.getByText('2 / 2')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(viewer).toHaveCount(0)
    await expect(heading(page)).toHaveText('Saturday, September 2, 2023')
  })

  test('opens the full-screen view on the photo that was tapped in the conversation', async ({ page }) => {
    await openNewest(page)

    await page.getByRole('region', { name: 'Conversation' }).locator('img').nth(1).click()
    const viewer = page.getByRole('dialog', { name: 'Photo' })
    await expect(viewer.getByText('2 / 2')).toBeVisible()
  })

  test('goes to the memory before and after, and the newest has none after it', async ({ page }) => {
    await openNewest(page)

    await expect(newer(page)).toBeDisabled()
    await older(page).click()
    await expect(heading(page)).toHaveText('Saturday, July 15, 2023')
    await older(page).click()
    await expect(heading(page)).toHaveText('Friday, July 14, 2023')
    await newer(page).click()
    await expect(heading(page)).toHaveText('Saturday, July 15, 2023')
  })

  test('the address of a memory stays the same, Back leaves the stage, and forward comes back to the memory that was on it', async ({ page }) => {
    await openStageFromSearch(page)

    await older(page).click()
    await expect(heading(page)).toHaveText('Saturday, July 15, 2023')
    expect(page.url()).toMatch(address)
    const second = page.url()

    // Stepping replaced the entry of the stage, so Back goes to the search it was entered from.
    await page.goBack()
    await expect(page).toHaveURL(/\/who-said-it$/)
    await page.goForward()
    await expect(heading(page)).toHaveText('Saturday, July 15, 2023')
    await expect(page).toHaveURL(second)
    await page.reload()
    await expect(heading(page)).toHaveText('Saturday, July 15, 2023')
  })

  test('opened by the old address of a month, shows the strip on that month; a dot opens a memory of it, and Back leaves the stage', async ({ page }) => {
    await signIn(page)
    await page.goto('/timeline/2023-07')
    // The first memory of the month, with the strip on the month (the old address is replaced).
    await expect(heading(page)).toHaveText('Friday, July 14, 2023')
    await expect(page).toHaveURL(/\/m\/[0-9a-f]{32}\?in=2023-07$/)
    await expect(crumbs(page).getByText('July', { exact: true })).toBeVisible()
    await expect(dots(page)).toHaveCount(2)

    await dots(page).last().click()
    await expect(heading(page)).toHaveText('Saturday, July 15, 2023')
    await expect(page).toHaveURL(/\?in=2023-07$/)
    // Stepping keeps the level, and the browser's Back leaves the stage for the page before it.
    await older(page).click()
    await expect(heading(page)).toHaveText('Friday, July 14, 2023')
    await expect(page).toHaveURL(/\?in=2023-07$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
    await expect(heading(page)).toHaveText('Saturday, September 2, 2023')
  })

  test('opens a pasted address in a new tab of the same device', async ({ page, context }) => {
    await openNewest(page)
    const memory = await newestAddress(page)
    const copy = await context.newPage()
    await copy.goto(memory)
    await expect(copy.getByRole('heading', { level: 1 })).toHaveText('Saturday, September 2, 2023')
  })

  test('is told the same thing for a memory that does not exist and for one that cannot be read', async ({ page }) => {
    await openNewest(page)
    await page.goto(`/m/${'0'.repeat(32)}`)
    await expect(page.getByRole('heading', { name: 'This memory is not here' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Newest memory' })).toBeVisible()
    await expect(page.getByText(CHAT)).toHaveCount(0)
  })

  test('shows every photo whole on the full-screen view, tall or wide, upright or sideways', async ({ page }) => {
    await openNewest(page)

    await stagePhoto(page).click()
    const viewer = page.getByRole('dialog', { name: 'Photo' })
    const whole = async (index: number) => {
      const view = page.viewportSize()!
      const image = viewer.locator('img').nth(index)
      await expect(image).toHaveJSProperty('complete', true)
      // The strip may still be sliding to this photo.
      await expect.poll(async () => Math.abs((await image.boundingBox())!.x)).toBeLessThan(2)
      const box = (await image.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(-1)
      expect(box.y).toBeGreaterThanOrEqual(-1)
      expect(box.x + box.width).toBeLessThanOrEqual(view.width + 1)
      expect(box.y + box.height).toBeLessThanOrEqual(view.height + 1)
    }
    // Photo 1 is a tall 9:16 portrait, photo 2 a wide 16:9 landscape.
    await whole(0)
    await viewer.getByRole('button', { name: 'Next photo' }).click()
    await expect(viewer.getByText('2 / 2')).toBeVisible()
    await whole(1)

    await page.setViewportSize({ width: 844, height: 390 })
    await whole(1)
    await viewer.getByRole('button', { name: 'Previous photo' }).click()
    await expect(viewer.getByText('1 / 2')).toBeVisible()
    await whole(0)
  })

  test('closes the full-screen view with the phone\'s Back and stays on the memory', async ({ page }) => {
    await openStageFromSearch(page)
    const memoryAddress = page.url()

    await stagePhoto(page).click()
    const viewer = page.getByRole('dialog', { name: 'Photo' })
    await expect(viewer).toBeVisible()
    await page.goBack()
    await expect(viewer).toHaveCount(0)
    await expect(page).toHaveURL(memoryAddress)
    await expect(heading(page)).toHaveText('Saturday, September 2, 2023')

    // Closing with the button leaves no extra step behind: one Back leaves the stage.
    await stagePhoto(page).click()
    await viewer.getByRole('button', { name: 'Close' }).click()
    await expect(viewer).toHaveCount(0)
    await page.goBack()
    await expect(page).toHaveURL(/\/who-said-it$/)
  })

  test('asks for fresh links once when a photo\'s link has run out, then shows the photo', async ({ page }) => {
    const signed: string[][] = []
    page.on('request', (request) => request.method() === 'POST' && request.url().endsWith('/object/sign/photos') && signed.push(request.postDataJSON().paths))
    // The first request of every large photo fails, as an expired link would.
    const tried = new Set<string>()
    await page.route(/\/object\/sign\/photos\/.+-view\.webp\?token=/, (route) => {
      const path = decodeURIComponent(new URL(route.request().url()).pathname.split('/object/sign/photos/')[1]!)
      if (tried.has(path)) return route.continue()
      tried.add(path)
      return route.abort()
    })
    await openNewest(page)
    const stage = stagePhoto(page).locator('img')
    await expect.poll(() => stage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
    const first = decodeURIComponent(new URL((await stage.getAttribute('src'))!).pathname.split('/object/sign/photos/')[1]!)
    // The second photo comes to the stage and has the same trouble.
    await page.getByRole('group', { name: 'Photos' }).getByRole('button').nth(1).click()
    await expect(page.getByText('2 / 2')).toBeVisible()
    await expect.poll(() => stage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
    const second = decodeURIComponent(new URL((await stage.getAttribute('src'))!).pathname.split('/object/sign/photos/')[1]!)
    expect([tried.has(first), tried.has(second)]).toEqual([true, true])
    // The memory's own links were signed once when it opened and once more for both photos together,
    // not once per photo.
    expect(signed.filter((paths) => paths.includes(first) && paths.includes(second))).toHaveLength(2)
  })

  test('shows a plain placeholder in the photo\'s shape when the fresh link fails too', async ({ page }) => {
    await page.route(/\/object\/sign\/photos\/.+-view\.webp\?token=/, (route) => route.abort())
    await openNewest(page)

    const gone = page.getByRole('figure').getByRole('img', { name: 'Photo could not load' })
    await expect(gone).toHaveCount(1)
    await expect(stagePhoto(page).locator('img')).toHaveCount(0)
    const tall = (await gone.boundingBox())!
    expect(tall.height).toBeGreaterThan(tall.width)
    await page.getByRole('group', { name: 'Photos' }).getByRole('button').nth(1).click()
    const wide = (await gone.boundingBox())!
    expect(wide.width).toBeGreaterThan(wide.height)
  })

  test('puts a day line where the conversation passes midnight', async ({ page }) => {
    await signIn(page)
    // 10 January 2023: the photo at 23:50, a message at 00:10 the next day.
    await stepTo(page, 'Tuesday, January 10, 2023')
    const talk = page.getByRole('region', { name: 'Conversation' })
    await expect(talk.getByText('Wednesday, January 11, 2023')).toBeVisible()
    await expect(talk.getByRole('heading', { level: 3 })).toHaveCount(1)
    await expect(talk.getByText('00:10', { exact: true })).toBeVisible()
  })

  test('sets the direction of each message by its own letters', async ({ page }) => {
    await openNewest(page)

    await expect(page.getByText('مرحبا يا أصدقاء')).toHaveAttribute('dir', 'auto')
  })

  test('reaches both of two memories from the same moment with older and newer', async ({ page }) => {
    await signIn(page)
    // Newest first: 2 Sep, 15 Jul, 14 Jul, 5 Mar, then two memories of 1 Feb 10:00, 22 Jan (Discord), 10 Jan, then 3 Aug 2019 (Android).
    await stepTo(page, 'Sunday, March 5, 2023')
    const earlier = older(page)
    const later = newer(page)

    await earlier.click()
    await expect(heading(page)).toHaveText('Wednesday, February 1, 2023')
    await expect(page).toHaveURL(address)
    const first = page.url()
    await earlier.click()
    await expect(heading(page)).toHaveText('Wednesday, February 1, 2023')
    await expect.poll(() => page.url()).not.toBe(first)
    const second = page.url()
    await earlier.click()
    await expect(heading(page)).toHaveText('Sunday, January 22, 2023')
    await earlier.click()
    await expect(heading(page)).toHaveText('Tuesday, January 10, 2023')
    // The Android chat (3 August 2019) is the oldest.
    await earlier.click()
    await expect(heading(page)).toHaveText('Saturday, August 3, 2019')
    await expect(earlier).toBeDisabled()
    await later.click()
    await expect(heading(page)).toHaveText('Tuesday, January 10, 2023')

    await later.click()
    await later.click()
    await expect(page).toHaveURL(second)
    await later.click()
    await expect(page).toHaveURL(first)
    await later.click()
    await expect(heading(page)).toHaveText('Sunday, March 5, 2023')
  })

  test('shows the timeline at its own address for a path the app does not know', async ({ page }) => {
    await signIn(page)
    await page.goto('/people/xyz')
    await expect(heading(page)).toHaveText('Saturday, September 2, 2023')
    await expect(page).toHaveURL(/\/$/)
  })

  test('is shown the private page, not "not here", when the link was replaced while a memory is open', async ({ page }) => {
    const name = fruit('Karpuz')
    await page.goto(addPerson(name))
    await expect(heading(page)).toBeVisible()
    const key = (await newestAddress(page)).split('/m/')[1]!
    await expect(older(page)).toBeEnabled()
    const oldToken = await accessToken(page)

    expect(ownerCommand(['person', 'relink', '--name', name]).status).toBe(0)

    // The old token is still one the auth server would accept for a while, yet the function gives it nothing.
    const read = await page.request.post(`${apiUrl}/rest/v1/rpc/memory_detail`, { headers: { apikey: publishableKey, authorization: `Bearer ${oldToken}` }, data: { p_key: key } })
    expect(read.status()).toBe(200)
    expect(await read.json()).toBeNull()

    await older(page).click()
    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    await expect(page.getByText('This memory is not here')).toHaveCount(0)
    await expect(page.getByText('Open your personal link first. After that, this address will work.')).toBeVisible()
  })

  test('is shown the private page, not an empty archive, when the link was replaced and Ezeli is pressed', async ({ page }) => {
    const name = fruit('Karpuz')
    await page.goto(addPerson(name))
    await expect(heading(page)).toBeVisible()
    await leaveStage(page)
    await expect(page).toHaveURL(/\/who-said-it$/)

    expect(ownerCommand(['person', 'relink', '--name', name]).status).toBe(0)

    await page.getByRole('link', { name: 'Ezeli', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'No memories yet' })).toHaveCount(0)
  })

  test('gets each sender\'s lasting person id with the display name, in the one request', async ({ page }) => {
    await openNewest(page)
    const key = (await newestAddress(page)).split('/m/')[1]!
    const read = await page.request.post(`${apiUrl}/rest/v1/rpc/memory_detail`, {
      headers: { apikey: publishableKey, authorization: `Bearer ${await accessToken(page)}` },
      data: { p_key: key },
    })
    const memory = await read.json()
    expect(memory.messages.map((m: { by: string; by_id: string }) => `${m.by}:${m.by_id}`)).toEqual(
      expect.arrayContaining(['Limon:limon', 'Karpuz:karpuz', 'Fıstık:fistik']),
    )
    expect(memory.photos.every((p: { by_id: string }) => typeof p.by_id === 'string')).toBe(true)
  })

  test.describe('with the browser set to Turkish', () => {
    test.use({ locale: 'tr-TR' })

    test('reads the media that is not in the export in Turkish', async ({ page }) => {
      await signIn(page)
      await stepTo(page, /3 Ağustos 2019/)

      await expect(page.getByRole('region', { name: 'Konuşma' }).getByText('Medya (dışa aktarımda yok)', { exact: true })).toBeVisible()
    })

    test('reads every label in Turkish and the messages as written', async ({ page }) => {
      await openStage(page)

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('2 Eylül 2023 Cumartesi')
      await expect(page.getByRole('button', { name: 'Daha eski anı' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Daha yeni anı' })).toBeVisible()
      const talk = page.getByRole('region', { name: 'Konuşma' })
      await expect(talk.getByText('Sesli mesaj', { exact: true })).toBeVisible()
      await expect(talk.getByText('Belge', { exact: true })).toBeVisible()
      await expect(talk.getByText('Gece yarısına az kaldı')).toBeVisible()

      await stagePhoto(page).click()
      const viewer = page.getByRole('dialog', { name: 'Fotoğraf' })
      await expect(viewer.getByRole('button', { name: 'Sonraki fotoğraf' })).toBeVisible()
      await expect(viewer.getByRole('button', { name: 'Kapat' })).toBeVisible()
    })
  })
})

test.describe('a visitor without a session', () => {
  test('is asked to open their personal link first, and gets nothing of the memory', async ({ page, browser }) => {
    // The address of a memory, from a friend's device.
    const friend = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' })
    const mine = await friend.newPage()
    await openNewest(mine)
    const memoryAddress = await newestAddress(mine)
    const link = addPerson(fruit('Limon'))

    const asked: string[] = []
    page.on('request', (request) => asked.push(request.url()))
    await page.goto(memoryAddress)
    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    await expect(page.getByText('Open your personal link first. After that, this address will work.')).toBeVisible()
    await expect(page).toHaveTitle('Ezeli')
    await expect(page.locator('body')).not.toContainText(CHAT)
    await expect(page.locator('body')).not.toContainText('Rota burada')
    expect(asked.filter((url) => url.includes('memory_detail') || url.includes('/storage/'))).toEqual([])

    // The database gives a visitor nothing either: the same answer as for a memory that is not there.
    const key = memoryAddress.split('/m/')[1]!
    for (const probe of [key, '0'.repeat(32)]) {
      const read = await page.request.post(`${apiUrl}/rest/v1/rpc/memory_detail`, { headers: { apikey: publishableKey }, data: { p_key: probe } })
      expect(read.status()).toBe(401)
      expect(await read.json()).toMatchObject({ code: '42501', message: 'permission denied for function memory_detail' })
    }

    // After signing in with the personal link on this device, the address opens the memory.
    await page.goto(link)
    await expect(heading(page)).toBeVisible()
    await page.goto(memoryAddress)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Saturday, September 2, 2023')
    await friend.close()
  })
})

test.describe("a visitor without a session, with the browser set to Turkish", () => {
  test.use({ locale: "tr-TR" })

  test("is told in Turkish to open their personal link first", async ({ page }) => {
    await page.goto(`/m/${"0".repeat(32)}`)
    await expect(page.getByText("Önce kişisel bağlantını aç. Ondan sonra bu adres çalışacak.")).toBeVisible()
  })
})
