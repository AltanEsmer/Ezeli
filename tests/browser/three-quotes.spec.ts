import { devices, expect, test } from '@playwright/test'
import { author, configureRound, options } from './quote-round.ts'
import { addPerson, fruit, ownerCommand } from './support.ts'

const quotes = ['Apricot telescope', 'Plum parade', 'Walnut submarine']

test('finishes three quotes, keeps the guesses across visits, and starts fresh for another friend', async ({ page, browser }) => {
  const { link, sources } = await configureRound(page, quotes, 1997)
  const { address, code } = sources[2]!
  const incomplete = ownerCommand(['quote', address, code, ...options])
  expect(incomplete.status).toBe(1)
  expect(incomplete.stderr).toContain('Give three groups')
  await page.goto(link)
  for (const [index, quote] of quotes.entries()) {
    await expect(page.getByRole('blockquote')).toHaveText(quote)
    const guess = index === 1 ? 'Fıstık' : author
    await page.getByRole('button', { name: guess, exact: true }).click()
    const reveal = `Limon wrote this. You guessed ${guess}.`
    await expect(page.getByRole('status')).toHaveText(reveal)
    await page.getByRole('link', { name: 'Open memory' }).click()
    await expect(page.getByRole('region', { name: 'Conversation' }).getByText(quote)).toBeInViewport()
    await page.goBack()
    await expect(page.getByRole('status')).toHaveText(reveal)
    await page.getByRole('button', { name: 'Continue' }).click()
  }
  await expect(page.getByRole('status')).toHaveText('Correct guesses: 2 / 3')
  for (const [index, quote] of quotes.entries()) {
    const memory = page.getByRole('link', { name: quote })
    await expect(memory).toHaveAttribute('href', sources[index]!.address)
    await expect(memory).toHaveAttribute('lang', 'tr')
  }

  const second = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 } })
  try {
    const friend = await second.newPage()
    const name = fruit('Erik')
    await friend.goto(addPerson(name))
    await expect(friend.getByRole('button', { name: `Menu: ${name}` })).toBeVisible()
    await friend.goto(link)
    await expect(friend.getByRole('blockquote')).toHaveText(quotes[0]!)
    await expect(friend.getByRole('button', { name: author, exact: true })).toBeEnabled()
    await expect(friend.getByRole('status')).toHaveCount(0)
    for (const quote of quotes) {
      await expect(friend.getByRole('blockquote')).toHaveText(quote)
      await friend.getByRole('button', { name: 'Karpuz', exact: true }).click()
      await friend.getByRole('button', { name: 'Continue' }).click()
    }
    await expect(friend.getByRole('status')).toHaveText('Correct guesses: 0 / 3')
    await expect(page.getByRole('status')).toHaveText('Correct guesses: 2 / 3')
  } finally {
    await second.close()
  }
})
