import { rmSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { addPerson, fruit, ownerCommand } from './support.ts'

test('opens the whole chat-local month and keeps it when returning from a Memory', async ({ page }) => {
  const dir = await makeSmallExport([
    { when: '30.11.2020, 23:59:59', text: 'Previous month' },
    { when: '01.12.2020, 00:00:00', text: 'First moment' },
    ...Array.from({ length: 20 }, (_, i) => ({ when: `${String(i + 2).padStart(2, '0')}.12.2020, 12:00:00`, text: `Synthetic Memory ${i + 1}` })),
    { when: '31.12.2020, 23:59:59', text: 'Last moment' },
    { when: '01.01.2021, 00:00:00', text: 'Next month' },
  ])
  try {
    const imported = ownerCommand(['import', dir, '--timezone', 'Europe/Istanbul', '--chat', 'Calendar boundaries', '--date-order', 'day-first', '--photo-gap', '0', '--before', '0', '--after', '0', '--people', 'tests/fixtures/whatsapp-iphone/people.json'])
    expect(imported.stderr).toBe('')
    expect(imported.status).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }

  await page.goto(addPerson(fruit('Kabak')))
  await expect(page.getByRole('article').first()).toBeVisible()
  const monthPath = '/timeline/2020-12'
  const month = page.getByRole('heading', { name: 'December 2020', exact: true })
  await page.goto(monthPath)
  await expect(month).toBeVisible()
  await expect(page.getByRole('article').first()).toContainText('Last moment')
  await expect.poll(async () => {
    const heading = (await month.boundingBox())!
    const first = (await page.getByRole('article').first().boundingBox())!
    return Math.round(heading.y + heading.height - first.y)
  }).toBeLessThanOrEqual(0)

  const first = page.getByRole('article').filter({ hasText: 'First moment' })
  // Earlier fixtures can add Memories to this month, so keep scrolling as each page loads.
  await expect.poll(async () => {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    return first.isVisible()
  }).toBe(true)
  await expect(page.getByRole('article').last()).toContainText('First moment')
  await expect(page.getByText('“Previous month”')).toHaveCount(0)
  await expect(page.getByText('“Next month”')).toHaveCount(0)

  await first.getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tuesday, December 1, 2020' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(monthPath)
  await expect(month).toBeVisible()
  await page.reload()
  await expect(page).toHaveURL(monthPath)
  await expect(month).toBeVisible()
  await expect(page.getByRole('article').first()).toContainText('Last moment')
})
