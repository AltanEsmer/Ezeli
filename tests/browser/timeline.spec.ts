// The archive as a friend meets it on the stage, newest first. The memories were saved by the real
// import of the made-up exports (import.setup.ts): 15 July and 14 July 2023 from one WhatsApp chat,
// 5 March 2023 from another, and 22 January 2023 from a Discord chat.
import { expect, test } from '@playwright/test'
import { addPerson, apiUrl, fruit, older, openStage, publishableKey, stageDate, stagePhoto, stepTo } from './support.ts'

const sentBy = (page: import('@playwright/test').Page) => page.getByText(/^Sent by |gönderdi$/)

test.describe('a visitor without a link', () => {
  test('is shown no memory, and the database and the bucket give them nothing', async ({ page, request }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    await expect(page.getByRole('figure')).toHaveCount(0)

    for (const table of ['timeline', 'timeline_months', 'chats', 'memories', 'messages', 'photos']) {
      const read = await request.get(`${apiUrl}/rest/v1/${table}?select=*`, { headers: { apikey: publishableKey } })
      expect(await read.json(), table).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: expect.anything() })]))
    }
    const page1 = await request.post(`${apiUrl}/rest/v1/rpc/timeline_page`, { headers: { apikey: publishableKey }, data: { p_newer: false, p_at: null, p_key: null, p_limit: 5 } })
    expect(page1.ok()).toBe(false)
    const files = await request.post(`${apiUrl}/storage/v1/object/list/photos`, {
      headers: { apikey: publishableKey },
      data: { prefix: '', limit: 10 },
    })
    expect(await files.json()).not.toEqual(expect.arrayContaining([expect.objectContaining({ name: expect.anything() })]))
  })
})

test.describe('a friend on the stage', () => {
  test('lands on the newest memory, with its date, its chat, its photo and who sent it', async ({ page }) => {
    await openStage(page)

    await expect(page).toHaveURL(/\/$/)
    await expect(stageDate(page)).toHaveText('Saturday, July 15, 2023')
    await expect(page.getByText('Kaş Tatili', { exact: true }).first()).toBeVisible()
    await expect(sentBy(page)).toHaveText('Sent by Fıstık')
    await expect(stagePhoto(page).locator('img')).toHaveCount(1)
  })

  test('meets the memories newest first, each with its date, its photos and who sent them', async ({ page }) => {
    await openStage(page)

    // One photo, then two, three and two: the large one on the stage and, when there are several, a small one for each.
    const expected = [
      ['Friday, July 14, 2023', 'Sent by Limon and Karpuz', 2],
      ['Sunday, March 5, 2023', 'Sent by Karpuz, Limon, and Fıstık', 3],
      ['Sunday, January 22, 2023', 'Sent by Limon', 2],
    ] as const
    for (const [date, by, photos] of expected) {
      await older(page).click()
      await expect(stageDate(page)).toHaveText(date)
      await expect(sentBy(page)).toHaveText(by)
      await expect(page.getByRole('group', { name: 'Photos' }).getByRole('button')).toHaveCount(photos)
    }
    // The oldest has nothing before it.
    await expect(older(page)).toBeDisabled()
  })

  test('meets a Discord memory among the WhatsApp ones, on the day it was sent in its chat, from the same Limon', async ({ page }) => {
    await openStage(page)

    // 21 January 22:30 UTC is 22 January in Istanbul. Limon is one person on both chats (the people
    // file joins the Discord id to the WhatsApp names).
    await stepTo(page, 'Sunday, January 22, 2023')
    await expect(page.getByText('Kış Sunucusu', { exact: true })).toBeVisible()
    await expect(sentBy(page)).toHaveText('Sent by Limon')
    const picture = stagePhoto(page).locator('img')
    await expect(picture).toHaveJSProperty('complete', true)
    expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  })

  test('sees the photos, which load from short-lived links to a private bucket', async ({ page }) => {
    await openStage(page)
    await older(page).click()
    await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')

    // The photo on the stage is the large version; the small ones along its edge are the small versions.
    const large = stagePhoto(page).locator('img')
    await expect(large).toHaveJSProperty('complete', true)
    expect(await large.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    expect(await large.getAttribute('src')).toMatch(/\/storage\/v1\/object\/sign\/photos\/.+-view\.webp\?token=/)
    const small = page.getByRole('group', { name: 'Photos' }).locator('img')
    await expect(small).toHaveCount(2)
    for (const picture of await small.all()) {
      await expect(picture).toHaveJSProperty('complete', true)
      expect(await picture.getAttribute('src')).toMatch(/-thumb\.webp\?token=/)
    }
    await expect(stagePhoto(page).getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
  })

  test('sees the memory on the day it was sent in the chat, wherever the reader is', async ({ browser }) => {
    // 14 July 17:58 UTC is already the 15th for a reader at UTC+14. The memory stays on the 14th.
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Pacific/Kiritimati' })
    const page = await context.newPage()
    await openStage(page)

    await expect(stageDate(page)).toHaveText('Saturday, July 15, 2023')
    await older(page).click()
    await expect(stageDate(page)).toHaveText('Friday, July 14, 2023')
    await context.close()
  })

  test.describe('with the browser set to Turkish', () => {
    test.use({ locale: 'tr-TR' })

    test('reads dates and the sender line in Turkish, and the names as they are', async ({ page }) => {
      await openStage(page)

      await expect(stageDate(page)).toHaveText('15 Temmuz 2023 Cumartesi')
      await expect(sentBy(page)).toHaveText('Fıstık gönderdi')
      await older(page).click()
      await expect(stageDate(page)).toHaveText('14 Temmuz 2023 Cuma')
      await expect(sentBy(page)).toHaveText('Limon ve Karpuz gönderdi')
    })
  })
})
