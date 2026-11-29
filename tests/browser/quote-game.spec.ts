import { expect, test } from '@playwright/test'
import { addPerson, fruit, ownerCommand } from './support.ts'

test.use({ locale: 'en-US' })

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
  const code = listed.stdout.split('\n').find((line) => line.endsWith(quote))?.split(' ')[0]
  expect(code).toBeTruthy()
  for (const names of [['Karpuz', 'Limon', 'Limon'], ['Karpuz', 'Fıstık', friend]]) {
    expect(ownerCommand(['quote', address, code!, ...names]).status).toBe(1)
  }
  const configured = ownerCommand(['quote', address, code!, 'Karpuz', 'Limon', 'Fıstık'])
  expect(configured.status, configured.stderr).toBe(0)
  const shared = new URL(configured.stdout.trim())
  expect(shared.pathname).toBe('/who-said-it')
  expect(shared.hash).toBe('')
  await page.goto(shared.href)
  await expect(page.getByRole('blockquote')).toHaveText(quote)
  for (const name of ['Karpuz', 'Limon', 'Fıstık']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeEnabled()
  }
  await page.getByRole('button', { name: 'Karpuz', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Limon wrote this. You guessed Karpuz.')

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
  const hidden = ownerCommand(['hide', address, code!, '--yes'])
  expect(hidden.status, hidden.stderr).toBe(0)
  await page.goBack()
  await expect(page.getByText('Bu soru artık mevcut değil.')).toBeVisible()
  await expect(page.getByText(quote, { exact: true })).toHaveCount(0)

  await page.goForward()
  await expect(page.getByRole('region', { name: 'Konuşma' })).toBeVisible()
  const relinked = ownerCommand(['person', 'relink', '--name', friend])
  expect(relinked.status, relinked.stderr).toBe(0)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
})

test('the shared game address gives a signed-out visitor Ezeli’s private view and preview', async ({ page }) => {
  await page.goto('/who-said-it')
  await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Ezeli')
  await expect(page.getByRole('blockquote')).toHaveCount(0)
})
