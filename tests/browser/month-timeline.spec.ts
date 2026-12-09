import { rmSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { addPerson, crumbs, dots, fruit, older, ownerCommand, stageDate } from './support.ts'

// The second test reads the archive the first one adds to, so they run in order.
test.describe.configure({ mode: 'serial' })

test('the old address of a month opens the stage on that month, with its memories as dots in order, and keeps the place on coming back', async ({ page }) => {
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
  await expect(stageDate(page)).toBeVisible()
  // The old address of the month opens the stage on its first memory, with the strip on the month.
  await page.goto('/timeline/2020-12')
  await expect(stageDate(page)).toHaveText('Tuesday, December 1, 2020')
  await expect(page).toHaveURL(/\/m\/[0-9a-f]{32}\?in=2020-12$/)
  await expect(crumbs(page).getByText('December', { exact: true })).toBeVisible()
  // The month's memories are its dots, in order: from "First moment" to "Last moment", none of the
  // next or the previous month. (Earlier fixtures can add memories to this month, so the count is a least.)
  await expect(dots(page).first()).toBeVisible()
  const names = await dots(page).evaluateAll((all) => all.map((dot) => dot.getAttribute('aria-label')!))
  expect(names.length).toBeGreaterThanOrEqual(22)
  expect(names[0]).toBe('Tuesday, December 1, 2020, First moment')
  expect(names.at(-1)).toBe('Thursday, December 31, 2020, Last moment')
  expect(names.join('\n')).not.toMatch(/Previous month|Next month/)
  // The large archive has memories in this month too; the twenty of this test come in their order among them.
  const own = names.filter((name) => name.includes('Synthetic Memory'))
  expect(own).toHaveLength(20)
  expect(own.slice(0, 3)).toEqual(['Wednesday, December 2, 2020, Synthetic Memory 1', 'Thursday, December 3, 2020, Synthetic Memory 2', 'Friday, December 4, 2020, Synthetic Memory 3'])
  expect(own.map((name) => Number(name.split('Synthetic Memory ')[1]))).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
  const days = names.map((name) => Number(name.match(/December (\d+), 2020/)![1]))
  expect(days).toEqual([...days].sort((a, b) => a - b))

  // The last memory of the month, by its dot; leaving the stage and coming Back, and a reload, keep it.
  await dots(page).last().click()
  await expect(stageDate(page)).toHaveText('Thursday, December 31, 2020')
  await page.getByRole('link', { name: 'Import photos', exact: true }).click()
  await expect(page).toHaveURL(/\/import$/)
  await page.goBack()
  await expect(stageDate(page)).toHaveText('Thursday, December 31, 2020')
  await expect(page).toHaveURL(/\?in=2020-12$/)
  await page.reload()
  await expect(stageDate(page)).toHaveText('Thursday, December 31, 2020')
  await expect(dots(page)).toHaveCount(names.length)

  // One memory older than the first of the month is of November: the strip follows it there.
  await dots(page).first().click()
  await expect(stageDate(page)).toHaveText('Tuesday, December 1, 2020')
  await older(page).click()
  await expect(stageDate(page)).toHaveText('Monday, November 30, 2020')
  await expect(page).toHaveURL(/\?in=2020-11$/)
  await expect(crumbs(page).getByText('November', { exact: true })).toBeVisible()
})

test('the old address of a month with no memories opens the first memory after it, or the newest, with the strip on that memory\'s month', async ({ page }) => {
  await page.goto(addPerson(fruit('Kabak')))
  await expect(stageDate(page)).toBeVisible()
  const newest = await stageDate(page).textContent()
  // The month in the address is the month of the memory on show.
  const monthShown = async () => {
    const shown = new Date(`${(await stageDate(page).textContent())!} UTC`)
    return `${shown.getUTCFullYear()}-${String(shown.getUTCMonth() + 1).padStart(2, '0')}`
  }

  // Long before the first memory: the first memory of the archive.
  await page.goto('/timeline/1990-01')
  await expect(page).toHaveURL(/\/m\/[^/?]+\?in=\d{4}-\d{2}$/)
  await expect(older(page)).toBeDisabled()
  expect(new URL(page.url()).searchParams.get('in')).toBe(await monthShown())
  await expect(crumbs(page)).toBeVisible()

  // Long after the last memory: the newest.
  await page.goto('/timeline/9990-01')
  await expect(page).toHaveURL(/\/m\/[^/?]+\?in=\d{4}-\d{2}$/)
  await expect(stageDate(page)).toHaveText(newest!)
  expect(new URL(page.url()).searchParams.get('in')).toBe(await monthShown())
})
