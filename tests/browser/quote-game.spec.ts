import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { makeSmallExport } from './large.ts'
import { addPerson, fruit, ownerCommand } from './support.ts'

test.use({ locale: 'en-US' })
test.describe.configure({ mode: 'serial' })

const quote = 'Dileğimi tuttum'

test('a friend guesses once, opens the exact quote in context, and returns to the same reveal', async ({ page }) => {
  // The memory-screen setup imports this invented conversation through the owner CLI.
  const friend = fruit('Armut')
  await page.goto(addPerson(friend))
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await page.getByRole('searchbox').fill('Dileğimi')
  const card = page.getByRole('article').filter({ hasText: 'July 21, 2018' })
  const address = (await card.getByRole('link').getAttribute('href'))!
  expect(address).toMatch(/^\/m\//)
  await page.goto(address)
  await expect(page.getByRole('region', { name: 'Conversation' }).getByRole('button', { name: /later messages/i })).toBeVisible()
  await expect(page.getByText(quote, { exact: true })).toHaveCount(0)
  const listed = ownerCommand(['memory', address])
  expect(listed.status, listed.stderr).toBe(0)
  const lines = listed.stdout.split('\n')
  const code = lineCode(lines, quote)
  const otherQuestions = ['Gece yarısını geçtik', 'Dönelim mi artık']
    .flatMap((text) => [address, lineCode(lines, text), 'Karpuz', 'Limon', 'Fıstık'])
  for (const names of [['Karpuz', 'Limon', 'Limon'], ['Karpuz', 'Fıstık', friend]]) {
    expect(ownerCommand(['quote', address, code, ...names, ...otherQuestions]).status).toBe(1)
  }
  const configured = ownerCommand(['quote', address, code, 'Karpuz', 'Limon', 'Fıstık', ...otherQuestions])
  expect(configured.status, configured.stderr).toBe(0)
  const shared = new URL(configured.stdout.trim())
  expect(shared.pathname).toBe('/who-said-it')
  expect(shared.hash).toBe('')
  await page.goto(shared.href)
  await expect(page.getByRole('blockquote')).toHaveText(quote)
  await expect(page.getByRole('blockquote')).toHaveAttribute('lang', 'tr')
  for (const name of ['Karpuz', 'Limon', 'Fıstık']) {
    const choice = page.getByRole('button', { name, exact: true })
    await expect(choice).toBeEnabled()
    await expect(choice).toHaveAttribute('lang', 'tr')
  }
  await page.getByRole('button', { name: 'Karpuz', exact: true }).click()
  const reveal = page.getByRole('status')
  await expect(reveal).toHaveText('Limon wrote this. You guessed Karpuz.')
  await expect(reveal.locator('[lang="tr"]')).toHaveText(['Limon', 'Karpuz'])

  await page.getByRole('link', { name: 'Open memory' }).click()
  const conversation = page.getByRole('region', { name: 'Conversation' })
  await expect(conversation.getByText(quote, { exact: true })).toBeInViewport()
  await expect(page.getByRole('button', { name: /Who said it/ })).toBeVisible()
  await expect(conversation.getByText('Gece yarısını geçtik', { exact: true })).toBeVisible()
  await expect(conversation.getByText('Dönelim mi artık', { exact: true })).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('status')).toHaveText('Limon wrote this. You guessed Karpuz.')
  await page.getByRole('button', { name: /Menu/ }).click()
  await page.getByRole('button', { name: 'Türkçe' }).click()
  await page.getByRole('button', { name: 'Kapat' }).click()
  await expect(page.getByRole('link', { name: 'Anıyı aç' })).toBeVisible()
  await expect(page.getByRole('blockquote')).toHaveText(quote)

  await page.getByRole('link', { name: 'Anıyı aç' }).click()
  const hidden = ownerCommand(['hide', address, code, '--yes'])
  expect(hidden.status, hidden.stderr).toBe(0)
  await page.goBack()
  await expect(page.getByRole('blockquote')).toHaveText('Gece yarısını geçtik')
  await expect(page.getByText(quote, { exact: true })).toHaveCount(0)

  await page.goForward()
  await expect(page.getByRole('region', { name: 'Konuşma' })).toBeVisible()
  const relinked = ownerCommand(['person', 'relink', '--name', friend])
  expect(relinked.status, relinked.stderr).toBe(0)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
})

test('an owner can curate a line beyond the first page of a long Memory', async ({ page }) => {
  const lateQuote = 'Lanterns beyond the bridge'
  const folder = await makeSmallExport([
    { when: '01.01.1996, 10:00:00', text: 'The first photo' },
    { when: '01.01.1996, 10:10:00', text: lateQuote },
  ])
  const chatFile = join(folder, '_chat.txt')
  try {
    const lines = readFileSync(chatFile, 'utf8').split('\n')
    const middle = Array.from({ length: 1_000 }, (_, i) => `[01.01.1996, 10:05:00] Limon L: Bridge message ${i + 1}`)
    lines.splice(2, 0, ...middle)
    writeFileSync(chatFile, lines.join('\n'))
    const imported = ownerCommand(['import', folder, '--people', 'tests/fixtures/whatsapp-iphone/people.json', '--timezone', 'Europe/Istanbul', '--chat', 'Long quote Memory', '--date-order', 'day-first'])
    expect(imported.status, imported.stderr).toBe(0)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }

  const friend = fruit('Armut')
  await page.goto(addPerson(friend))
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await page.getByRole('searchbox').fill(lateQuote)
  const card = page.getByRole('article').filter({ hasText: lateQuote })
  const address = (await card.getByRole('link').getAttribute('href'))!
  const listed = ownerCommand(['memory', address])
  expect(listed.status, listed.stderr).toBe(0)
  const lines = listed.stdout.split('\n')
  const index = lines.findIndex((line) => line.endsWith(lateQuote))
  expect(index).toBeGreaterThan(1_000)
  const round = [lateQuote, 'Bridge message 1', 'Bridge message 2']
    .flatMap((text) => [address, lineCode(lines, text), 'Karpuz', 'Limon', friend])
  const configured = ownerCommand(['quote', ...round])
  expect(configured.status, configured.stderr).toBe(0)
  await page.goto(configured.stdout.trim())
  await expect(page.getByRole('blockquote')).toHaveText(lateQuote)
})

function lineCode(lines: string[], quote: string) {
  const code = lines.find((line) => line.endsWith(quote))?.split(' ')[0]
  expect(code).toBeTruthy()
  return code!
}

test('the shared game address gives a signed-out visitor Ezeli’s private view and preview', async ({ page }) => {
  await page.goto('/who-said-it')
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Ezeli')
  await expect(page.getByRole('blockquote')).toHaveCount(0)
})
