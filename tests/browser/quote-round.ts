import { rmSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { addPerson, fruit, ownerCommand } from './support.ts'

export const options = ['Karpuz', 'Limon', 'Fıstık']
export const author = 'Limon'

export async function configureRound(page: Page, quotes: string[], year: number) {
  const folder = await makeSmallExport(quotes.map((text, i) => ({ when: `0${i + 1}.01.${year}, 10:00:00`, text })))
  try {
    runOwner(['import', folder, '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', `Quote round ${year}`, '--date-order', 'day-first'])
  } finally {
    rmSync(folder, { force: true, recursive: true })
  }

  await page.goto(addPerson(fruit('Armut')))
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  const sources = []
  for (const quote of quotes) {
    await page.getByRole('searchbox').fill(quote)
    const card = page.getByRole('article').filter({ has: page.getByRole('blockquote').filter({ hasText: quote }) })
    const address = (await card.getByRole('link').getAttribute('href'))!
    const code = runOwner(['memory', address]).split('\n').find((line) => line.endsWith(quote))?.split(' ')[0]
    expect(code).toBeTruthy()
    sources.push({ address, code: code! })
  }
  const link = runOwner(['quote', ...sources.flatMap(({ address, code }) => [address, code, ...options])]).trim()
  return { link, sources }
}

export function runOwner(args: string[]) {
  const result = ownerCommand(args)
  expect(result.status, result.stderr).toBe(0)
  return result.stdout
}
