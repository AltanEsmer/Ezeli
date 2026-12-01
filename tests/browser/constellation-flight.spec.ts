import { expect, test } from '@playwright/test'
import { addPerson, clearConstellationFixture, constellationFixture, expectNoSidewaysScroll, fruit, openWide, ownerCommand } from './support.ts'

const originalLine = 'Çok güzel çıkmış! Işık şahane'

test.use({ locale: 'en-US' })
test.beforeEach(() => {
  clearConstellationFixture()
  constellationFixture(`
    with refs as (
      select pe.display_name,
        jsonb_build_object('kind', 'photo', 'memory', m.id, 'item', p.message_id) as star
      from public.photos p join public.memories m on m.id = p.memory_id
      join public.chats c on c.id = m.chat_id
      join public.people pe on pe.id = p.person_id
      where c.name = 'Kaş Tatili'
    ), quote as (
      select jsonb_build_object('kind', 'quote', 'memory', m.id, 'item', g.id) as star
      from public.messages g join public.memories m on m.id = g.memory_id
      join public.chats c on c.id = m.chat_id
      where c.name = 'Kaş Tatili' and g.text = '${originalLine}'
    )
    select vault.create_secret(jsonb_build_object(
      'featured', (select star from refs where display_name = 'Karpuz'),
      'stars', jsonb_build_array(
        (select star from refs where display_name = 'Limon'),
        (select star from refs where display_name = 'Fıstık'),
        (select star from quote)
      )
    )::text, 'ezeli_constellation')
  `)
})
test.afterEach(clearConstellationFixture)

test('a journey reveals the selected Memory before settling and the star can be revisited', async ({ browser }) => {
  const { context, page } = await openWide(browser, addPerson(fruit('Erik')))
  try {
    const journey = page.getByRole('dialog', { name: 'Journey to the memory' })
    const star = page.getByRole('button', { name: /Star 1.*Limon/ })
    await expect(journey).toBeHidden()
    await star.press('Enter')
    await expect(journey.getByRole('button', { name: 'Skip journey' })).toBeFocused()
    await expect(journey.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
    await expect(journey).toBeHidden()
    await expect(star).toBeFocused()
    await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
    await expect(page.getByRole('status')).toContainText('Photo sent by Limon')
    await page.getByRole('link', { name: 'Open memory' }).click()
    await page.goBack()
    await expect(star).toBeFocused()
    await expect(journey).toBeHidden()
    await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
    const quote = page.getByRole('button', { name: /Star 3.*Fıstık/ })
    await quote.click()
    await expect(journey).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(journey).toBeHidden()
    await expect(quote).toBeFocused()
    await expect(page.getByRole('blockquote')).toHaveText(originalLine)
  } finally {
    await context.close()
  }
})

test('touch can skip straight to a preview or open the archive during travel', async ({ page }) => {
  await page.goto(addPerson(fruit('Erik')))
  const journey = page.getByRole('dialog', { name: 'Journey to the memory' })
  const star = page.getByRole('button', { name: /Star 1.*Limon/ })
  await star.tap()
  await expect(journey).toBeVisible()
  await expectNoSidewaysScroll(page)
  await journey.getByRole('button', { name: 'Skip journey' }).tap()
  await expect(journey).toBeHidden()
  await expect(star).toBeFocused()
  await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
  await page.getByRole('button', { name: /Star 2.*Fıstık/ }).tap()
  await journey.getByRole('link', { name: 'All memories', exact: true }).tap()
  await expect(page).toHaveURL(/\/memories$/)
  await expect(journey).toBeHidden()
  await expect(page.getByRole('article').first()).toBeVisible()
})

test('choosing reduced motion before or during a journey leaves the selected preview', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(addPerson(fruit('Erik')))
  const journey = page.getByRole('dialog', { name: 'Journey to the memory' })
  await page.getByRole('button', { name: /Star 1.*Limon/ }).tap()
  await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
  await expect(journey).toBeHidden()

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: /Star 2.*Fıstık/ }).tap()
  await expect(journey).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(journey).toBeHidden({ timeout: 1000 })
  await expect(page.getByRole('img', { name: 'Photo sent by Fıstık' })).toBeVisible()
})

test('losing a graphics context settles the journey and keeps the archive available', async ({ page }) => {
  await page.goto(addPerson(fruit('Erik')))
  const journey = page.getByRole('dialog', { name: 'Journey to the memory' })
  await page.getByRole('button', { name: /Star 1.*Limon/ }).tap()
  await expect(journey).toBeVisible()
  await journey.locator('canvas').evaluate((surface: HTMLCanvasElement) => {
    surface.getContext('webgl')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(journey).toBeHidden({ timeout: 1000 })
  await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
  await page.getByRole('link', { name: 'All memories', exact: true }).tap()
  await expect(page).toHaveURL(/\/memories$/)
})

test('a browser without WebGL can still select and open the Memory', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
      return /webgl/.test(kind) ? null : Reflect.apply(getContext, this, [kind, ...args])
    } as typeof getContext
  })
  await page.goto(addPerson(fruit('Erik')))
  await page.getByRole('button', { name: /Star 1.*Limon/ }).tap()
  await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible({ timeout: 1000 })
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('link', { name: 'Open memory' }).tap()
  await expect(page.getByRole('heading', { name: 'Friday, July 14, 2023' })).toBeVisible()
})

test('a photo that fails to load leaves the cover and other choices usable', async ({ page }) => {
  await page.goto(addPerson(fruit('Erik')))
  const cover = page.getByRole('img', { name: 'Photo sent by Karpuz' })
  const coverPath = new URL((await cover.getAttribute('src'))!).pathname
  await page.route('**/storage/v1/object/sign/photos/**', (route) =>
    new URL(route.request().url()).pathname === coverPath ? route.continue() : route.abort())
  const star = page.getByRole('button', { name: /Star 1.*Limon/ })
  await star.tap()
  await expect(star).toHaveCount(0)
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(cover).toBeVisible()
  await expect(page.getByRole('button', { name: /Star 1.*Fıstık/ })).toBeVisible()
  const archive = page.getByRole('link', { name: 'All memories', exact: true })
  await expect(archive).toBeFocused()
  await archive.tap()
  await expect(page).toHaveURL(/\/memories$/)
})

test('hiding an original chat line during travel prevents an arrival on that line', async ({ page }) => {
  await page.goto(addPerson(fruit('Erik')))
  const address = (await page.getByRole('link', { name: 'Open memory' }).getAttribute('href'))!
  const listing = ownerCommand(['memory', address])
  const code = listing.stdout.split('\n').find((line) => line.includes(originalLine))!.trim().split(/\s+/)[0]!
  const quote = page.getByRole('button', { name: /Star 3.*Fıstık/ })
  const journey = page.getByRole('dialog', { name: 'Journey to the memory' })
  await quote.tap()
  await expect(journey).toBeVisible()

  const hidden = ownerCommand(['hide', address, code])
  expect(hidden.status, hidden.stderr).toBe(0)
  try {
    await expect(journey.getByText(originalLine, { exact: true })).toHaveCount(0)
    await expect(journey).toBeHidden()
    await expect(quote).toHaveCount(0)
    await expect(page.getByText(originalLine, { exact: true })).toHaveCount(0)
    await expect(page.getByRole('img', { name: 'Photo sent by Karpuz' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'All memories', exact: true })).toBeFocused()
  } finally {
    const marks = ownerCommand(['hidden']).stdout.split('\n')
    const start = marks.findIndex((line) => line.trim() === 'Kaş Tatili')
    const marked = marks.slice(start + 1).find((line) => /Fıstık.*: message/.test(line))!.trim().split(/\s+/)[0]!
    expect(ownerCommand(['show', marked]).status).toBe(0)
    const restored = ownerCommand(['import', 'tests/fixtures/whatsapp-iphone/weekend', '--people',
      'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', 'Kaş Tatili'])
    expect(restored.status, restored.stderr).toBe(0)
  }
})
