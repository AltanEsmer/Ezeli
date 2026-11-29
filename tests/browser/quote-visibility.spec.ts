import { expect, test } from '@playwright/test'
import { author, configureRound, runOwner } from './quote-round.ts'

test.describe.configure({ mode: 'serial' })

test('skips a hidden line before play and a Memory hidden while the friend visits it', async ({ page }) => {
  const quotes = ['Peach compass', 'Hazelnut ferry', 'Cherry lantern']
  const { link, sources } = await configureRound(page, quotes, 1998)
  runOwner(['hide', sources[0]!.address, sources[0]!.code, '--yes'])

  await page.goto(link)
  await expect(page.getByRole('blockquote')).toHaveText(quotes[1]!)
  await page.getByRole('button', { name: author, exact: true }).click()
  await page.getByRole('link', { name: 'Open memory' }).click()
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText(quotes[1]!)).toBeInViewport()
  runOwner(['hide', sources[1]!.address, '--yes'])
  await page.goBack()

  await expect(page.getByRole('blockquote')).toHaveText(quotes[2]!)
  await page.getByRole('button', { name: author, exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('status')).toHaveText('Correct guesses: 1 / 1')
  const result = page.getByRole('link', { name: quotes[2]! })
  await expect(result).toHaveAttribute('href', sources[2]!.address)
  for (const quote of quotes.slice(0, 2)) await expect(page.getByText(quote, { exact: true })).toHaveCount(0)

  await result.click()
  await expect(page.getByRole('region', { name: 'Conversation' }).getByText(quotes[2]!)).toBeInViewport()
  runOwner(['hide', sources[2]!.address, sources[2]!.code, '--yes'])
  await page.goBack()
  await expect(page).toHaveURL(link)
  await expect(page.getByRole('status')).toHaveText('This game is no longer available.')
  await expect(page.getByRole('blockquote')).toHaveCount(0)
  await expect(result).toHaveCount(0)
})

test('rechecks the score and links before showing results', async ({ page }) => {
  const quotes = ['Mulberry clouds', 'Lime trampoline', 'Kiwi canoe']
  const { link, sources } = await configureRound(page, quotes, 1999)
  await page.goto(link)

  for (const [index, quote] of quotes.entries()) {
    await expect(page.getByRole('blockquote')).toHaveText(quote)
    await page.getByRole('button', { name: index === 2 ? 'Karpuz' : author, exact: true }).click()
    if (index === 2) runOwner(['hide', sources[0]!.address, sources[0]!.code, '--yes'])
    await page.getByRole('button', { name: 'Continue' }).click()
  }

  await expect(page.getByRole('status')).toHaveText('Correct guesses: 1 / 2')
  await expect(page.getByRole('link', { name: quotes[0]! })).toHaveCount(0)
  for (const quote of quotes.slice(1)) await expect(page.getByRole('link', { name: quote })).toBeVisible()
})
