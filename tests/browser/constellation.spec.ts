import { expect, test } from '@playwright/test'
import { addPerson, clearConstellationFixture, constellationFixture, expectNoSidewaysScroll, fruit, openWide } from './support.ts'

test.beforeEach(clearConstellationFixture)
test.afterEach(clearConstellationFixture)

test('friends share the featured Memory and can return home or open the archive directly', async ({ browser, page }) => {
  constellationFixture(`
    select vault.create_secret(jsonb_build_object('featured', jsonb_build_object('memory', m.id, 'item', p.message_id))::text, 'ezeli_constellation')
    from public.photos p
    join public.memories m on m.id = p.memory_id
    join public.chats c on c.id = m.chat_id
    join public.people pe on pe.id = p.person_id
    where c.name = 'Kaş Tatili' and m.at at time zone c.timezone between '2023-07-14' and '2023-07-15'
      and pe.display_name = 'Karpuz'
    order by p.at, p.seq limit 1
  `)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
  await expect(page.getByRole('img')).toHaveCount(0)

  await page.goto(addPerson(fruit('Erik')))
  const cover = page.getByRole('img', { name: 'Photo sent by Karpuz' })
  const archive = page.getByRole('link', { name: 'All memories', exact: true })
  await expect(page.getByRole('heading', { name: 'Memory Constellation' })).toBeVisible()
  await expect(archive).toBeInViewport()
  await expect(cover).toBeInViewport()
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await expectNoSidewaysScroll(page)
  expect(new URL(page.url()).hash).toBe('')

  const open = page.getByRole('link', { name: 'Open memory', exact: true })
  const address = await open.getAttribute('href')
  const wide = await openWide(browser, addPerson(fruit('Ayva')), { locale: 'tr-TR' })
  try {
    await expect(wide.page.getByRole('heading', { name: 'Anı Takımyıldızı' })).toBeVisible()
    await expect(wide.page.getByRole('link', { name: 'Tüm anılar' })).toBeInViewport()
    await expect(wide.page.getByRole('img', { name: 'Karpuz gönderdi' })).toBeInViewport()
    await expect(wide.page.getByText('14 Temmuz 2023 Cuma')).toBeVisible()
    await expect(wide.page.getByRole('link', { name: 'Anıyı aç' })).toHaveAttribute('href', address!)
    await expectNoSidewaysScroll(wide.page)
  } finally {
    await wide.context.close()
  }

  await open.click()
  await expect(page.getByRole('heading', { name: 'Friday, July 14, 2023' })).toBeVisible()
  await expect(page.getByRole('figure').getByRole('img', { name: 'Photo sent by Karpuz' })).toBeVisible()
  await page.getByRole('button', { name: /Memory Constellation/ }).click()
  await expect(cover).toBeVisible()
  await archive.tap()
  await expect(page).toHaveURL(/\/memories$/)
  await expect(page.getByRole('article').first().getByRole('heading')).toHaveText('Saturday, July 15, 2023')

  await page.setViewportSize({ width: 320, height: 480 })
  await page.getByRole('article').last().scrollIntoViewIfNeeded()
  await page.getByRole('navigation').getByRole('link', { name: 'Ezeli' }).click()
  await expect(archive).toBeInViewport()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expectNoSidewaysScroll(page)
})

test('the archive stays available when a featured Memory is missing or the home cannot load', async ({ page }) => {
  await page.goto(addPerson(fruit('Erik')))
  const archive = page.getByRole('link', { name: 'All memories', exact: true })
  await expect(page.getByText('No featured memory')).toBeVisible()
  await expect(archive).toBeInViewport()

  let release!: () => void
  const pause = new Promise<void>((ready) => { release = ready })
  await page.route('**/rest/v1/rpc/constellation_home', async (route) => {
    await pause
    await route.fulfill({ status: 400, json: { message: 'Unavailable' } })
  })
  await page.reload()
  try {
    await expect(page.getByRole('status')).toHaveText('Loading')
    await expect(archive).toBeInViewport()
  } finally {
    release()
  }
  await expect(page.getByRole('status')).toHaveText('Could not load')
  await archive.tap()
  await expect(page.getByRole('article').first()).toBeVisible()
})

test('a keyboard or touch selection opens its photo Memory and Back restores the same star', async ({ browser, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  constellationFixture(`
    with photos as (
      select m.id, p.message_id as item, pe.display_name
      from public.photos p join public.memories m on m.id = p.memory_id
      join public.chats c on c.id = m.chat_id
      join public.people pe on pe.id = p.person_id
      where c.name = 'Kaş Tatili'
    ), refs as (
      select display_name, jsonb_build_object('kind', 'photo', 'memory', id, 'item', item) as star from photos
    )
    select vault.create_secret(jsonb_build_object(
      'featured', (select star from refs where display_name = 'Karpuz'),
      'stars', jsonb_build_array(
        (select star from refs where display_name = 'Fıstık'),
        (select star from refs where display_name = 'Limon'),
        (select star from refs where display_name = 'Limon')
      )
    )::text, 'ezeli_constellation')
  `)
  await page.goto(addPerson(fruit('Erik')))
  const group = page.getByRole('group', { name: 'Memory stars' })
  const stars = group.getByRole('button')
  await expect(stars).toHaveCount(2)
  await expect(stars.first()).toHaveAccessibleName(/Fıstık/)
  await expect(page.getByRole('img', { name: 'Photo sent by Karpuz' })).toBeVisible()

  const wide = await openWide(browser, addPerson(fruit('Ayva')), { locale: 'tr-TR' })
  try {
    const wideStars = wide.page.getByRole('group', { name: 'Anı yıldızları' }).getByRole('button')
    await expect(wideStars.first()).toHaveAccessibleName(/Fıstık gönderdi · 15 Tem 2023/)
    await expect(wideStars.first()).toBeInViewport()
    await expect(wide.page.getByRole('link', { name: 'Tüm anılar', exact: true })).toBeInViewport()
    await expectNoSidewaysScroll(wide.page)
  } finally {
    await wide.context.close()
  }

  const limon = stars.filter({ hasText: 'Limon' })
  await limon.focus()
  await page.keyboard.press('Enter')
  await expect(limon).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('status')).toContainText('Photo sent by Limon')
  await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
  await page.getByRole('link', { name: 'Open memory' }).click()
  await expect(page.getByRole('heading', { name: 'Friday, July 14, 2023' })).toBeVisible()
  await expect(page.getByRole('figure').getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
  await page.goBack()
  await expect(limon).toBeFocused()
  await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()

  await stars.first().tap()
  await expect(page.getByRole('img', { name: 'Photo sent by Fıstık' })).toBeVisible()
  await expectNoSidewaysScroll(page)
  await page.reload()
  await expect(page.getByRole('img', { name: 'Photo sent by Karpuz' })).toBeVisible()
  await page.getByRole('link', { name: 'All memories', exact: true }).tap()
  await expect(page).toHaveURL(/\/memories$/)
})

test('a quote star shows the original line and opens it in its conversation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  constellationFixture(`
    with photos as (
      select jsonb_build_object('kind', 'photo', 'memory', m.id, 'item', p.message_id) as ref, pe.display_name
      from public.photos p join public.memories m on m.id = p.memory_id
      join public.chats c on c.id = m.chat_id
      join public.people pe on pe.id = p.person_id
      where c.name = 'Kaş Tatili'
    ), quote as (
      select jsonb_build_object('kind', 'quote', 'memory', m.id, 'item', g.id) as ref
      from public.messages g join public.memories m on m.id = g.memory_id
      join public.chats c on c.id = m.chat_id
      where c.name = 'Kaş Tatili' and g.text like 'İskeleye gelin%'
    )
    select vault.create_secret(jsonb_build_object(
      'featured', (select ref from photos where display_name = 'Karpuz'),
      'stars', jsonb_build_array(
        (select ref from quote), (select ref from photos where display_name = 'Limon')
      )
    )::text, 'ezeli_constellation')
  `)
  await page.goto(addPerson(fruit('Erik')))
  const stars = page.getByRole('group', { name: 'Memory stars' }).getByRole('button')
  await expect(stars).toHaveCount(2)
  const quote = stars.first()
  await expect(quote).toHaveAccessibleName(/Karpuz/)
  await quote.tap()
  const original = 'İskeleye gelin\ngün batımı çok güzel\n\nşarj aletini unutmayın'
  const preview = page.getByRole('blockquote')
  await expect(preview).toBeVisible()
  expect(await preview.textContent()).toBe(original)

  await page.getByRole('link', { name: 'Open memory' }).click()
  const talk = page.getByRole('region', { name: 'Conversation' })
  await expect(talk.locator(':focus')).toHaveText(original)
  await expect(talk.getByText('Ben geldim bile 😎', { exact: true })).toBeVisible()
  await expect(talk.getByText('Çok güzel çıkmış! Işık şahane', { exact: true })).toBeVisible()

  await page.goBack()
  await expect(quote).toBeFocused()
  await expect(preview).toHaveText(original)
  await stars.last().tap()
  await expect(page.getByRole('img', { name: 'Photo sent by Limon' })).toBeVisible()
  await expect(preview).toHaveCount(0)
})

test('an authored photo caption and its photo are distinct localized star destinations', async ({ browser }) => {
  constellationFixture(`
    with images as (
      select m.id as memory, g.id as item, g.text
      from public.messages g join public.memories m on m.id = g.memory_id
      join public.chats c on c.id = m.chat_id
      where c.name = 'Kış Sunucusu' and g.media_kind = 'photo'
    ), stars as (
      select jsonb_build_array(
        jsonb_build_object('kind', 'quote', 'memory', memory, 'item', item),
        jsonb_build_object('kind', 'photo', 'memory', memory, 'item', item)
      ) as refs
      from images where text = 'Kar yağıyor'
    )
    select vault.create_secret(jsonb_build_object('stars', refs || jsonb_build_array(
      (select jsonb_build_object('kind', 'quote', 'memory', memory, 'item', item) from images where text = '')
    ))::text, 'ezeli_constellation')
    from stars
  `)
  const wide = await openWide(browser, addPerson(fruit('Ayva')), { locale: 'tr-TR', reducedMotion: 'reduce' })
  try {
    const { page } = wide
    const stars = page.getByRole('group', { name: 'Anı yıldızları' }).getByRole('button')
    await expect(stars).toHaveCount(2)
    const quote = stars.first()
    const photo = stars.last()
    await expect(quote).toHaveAccessibleName(/1\. yıldız · Limon yazdı · 22 Oca 2023/)
    await expect(photo).toHaveAccessibleName(/2\. yıldız · Limon gönderdi · 22 Oca 2023/)
    await expect(page.getByRole('img', { name: 'Limon gönderdi' })).toBeVisible()

    await quote.click()
    await expect(page.getByRole('blockquote')).toHaveText('Kar yağıyor')
    await expect(photo).toHaveAttribute('aria-pressed', 'false')
    await photo.click()
    await expect(page.getByRole('img', { name: 'Limon gönderdi' })).toBeVisible()
    await expect(quote).toHaveAttribute('aria-pressed', 'false')

    await quote.click()
    await page.getByRole('link', { name: 'Anıyı aç' }).click()
    await expect(page.getByRole('region', { name: 'Konuşma' }).locator(':focus')).toHaveText('Kar yağıyor')
    await page.goBack()
    await expect(quote).toBeFocused()
    await expect(page.getByRole('blockquote')).toHaveText('Kar yağıyor')
  } finally {
    await wide.context.close()
  }
})
