import { rmSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { addPerson, fruit, ownerCommand } from './support.ts'

test.use({ locale: 'en-US' })

test('opens a nearby Memory from the same chat with no GPS and returns with Back', async ({ page }) => {
  const chat = 'Paper kite picnic'
  const folder = await makeSmallExport([
    { when: '08.05.2002, 20:00:00', text: 'Packing paper kites' },
    { when: '09.05.2002, 08:00:00', text: 'Flying paper kites' },
  ])
  try {
    const result = ownerCommand(['import', folder, '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'UTC', '--chat', chat, '--date-order', 'day-first'])
    expect(result.status, result.stderr).toBe(0)
  } finally {
    rmSync(folder, { force: true, recursive: true })
  }

  await page.goto(addPerson(fruit('Peach')))
  const startingMemory = page.getByRole('article').filter({ hasText: 'Packing paper kites' })
  await startingMemory.getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wednesday, May 8, 2002')
  const origin = page.url()
  const related = page.getByRole('region', { name: 'Related memories' })
  await expect(related.getByRole('heading', { name: 'Related memories' })).toBeVisible()
  const nearby = related.getByRole('link')
  await expect(nearby).toHaveCount(1)
  await expect(nearby).toContainText('May 9, 2002')
  await expect(nearby).toContainText(chat)
  await expect(nearby).toContainText('Same chat, within 24 hours')
  await nearby.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thursday, May 9, 2002')
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText('Flying paper kites')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(origin)
  await expect(nearby).toContainText('May 9, 2002')
})
