import { rmSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { addPerson, crumbs, dots, expectNoSidewaysScroll, fruit, ownerCommand, stageDate, stagePhoto } from './support.ts'
import wipe from './wipe.ts'

test('Other years goes to the same month of the chosen year, with the strip on that month', async ({ page }) => {
  test.setTimeout(300_000)
  // This final project needs exact year options, independent of the earlier synthetic archive.
  await wipe()
  const dir = await makeSmallExport([
    { when: '03.08.2039, 15:00:00', text: 'Summer bicycle ride' },
    { when: '27.08.2039, 15:00:00', text: 'Late summer picnic' },
    { when: '01.09.2039, 00:00:00', text: 'First autumn evening' },
    { when: '31.07.2040, 23:59:59', text: 'The neighboring month' },
    { when: '01.08.2041, 00:01:00', text: 'Midnight garden', photos: 2 },
    { when: '09.08.2045, 15:00:00', text: 'Clouds over the lake' },
  ])
  try {
    const imported = ownerCommand(['import', dir, '--timezone', 'Europe/Istanbul', '--chat', 'Synthetic summers', '--date-order', 'day-first', '--people', 'tests/fixtures/whatsapp-iphone/people.json'])
    expect(imported.stderr).toBe('')
    expect(imported.status).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }

  await page.goto(addPerson(fruit('Erik')))
  await expect(stageDate(page)).toBeVisible()
  // The old address of a month opens its first memory with the strip on that month.
  await page.goto('/timeline/2041-08')
  await expect(stageDate(page)).toHaveText('Thursday, August 1, 2041')
  await expect(page).toHaveURL(/\?in=2041-08$/)
  const detailUrl = page.url()
  await page.getByRole('group', { name: 'Photos' }).getByRole('button').nth(1).click()
  await expect(stagePhoto(page)).toHaveAccessibleName('Open photo 2')

  const menu = page.getByText('Other years', { exact: true })
  await expect(menu).toBeVisible()
  await menu.focus()
  await page.keyboard.press('Enter')
  const years = page.getByRole('link', { name: /^\d{4}$/ })
  await expect(years).toHaveText(['2045', '2039'])
  await expectNoSidewaysScroll(page)
  // Inside the list of years the arrow keys do not step to another memory.
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(detailUrl)
  await page.keyboard.press('Tab')
  await expect(years.first()).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(detailUrl)
  await page.keyboard.press('Escape')
  await expect(years).toHaveCount(0)
  await expect(menu).toBeFocused()
  await expect(stagePhoto(page)).toHaveAccessibleName('Open photo 2')

  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(years.last()).toBeFocused()
  await page.keyboard.press('Enter')
  // The same month of the chosen year: its first memory, with the strip on August 2039.
  await expect(stageDate(page)).toHaveText('Wednesday, August 3, 2039')
  await expect(page).toHaveURL(/\/m\/[0-9a-f]{32}\?in=2039-08$/)
  await expect(crumbs(page).getByText('August', { exact: true })).toBeVisible()
  expect(await dots(page).evaluateAll((all) => all.map((dot) => dot.getAttribute('aria-label')))).toEqual([
    'Wednesday, August 3, 2039, Summer bicycle ride',
    'Saturday, August 27, 2039, Late summer picnic',
  ])

  await page.goBack()
  await expect(page).toHaveURL(detailUrl)
  await expect(menu).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL(/\?in=2039-08$/)
  await expect(dots(page)).toHaveCount(2)

  await page.getByRole('button', { name: /^Menu:/ }).click()
  await page.getByRole('button', { name: 'Türkçe' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await page.getByRole('button', { name: 'Kapat', exact: true }).click()
  await expect(page.getByText('Diğer yıllar', { exact: true })).toBeVisible()

  // A month that exists in one year only has no list of other years.
  await page.goto('/timeline/2040-07', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await expect(page.getByText('Diğer yıllar', { exact: true })).toHaveCount(0)
})
