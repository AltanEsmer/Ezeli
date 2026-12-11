import { expect, test } from '@playwright/test'
import { addPerson, apiUrl, fruit, secretKey } from './support.ts'

async function worker(status: 'idle' | 'done', online: boolean) {
  const response = await fetch(`${apiUrl}/rest/v1/discord_sync_state?singleton=eq.true`, {
    method: 'PATCH',
    headers: { apikey: secretKey, 'content-type': 'application/json' },
    body: JSON.stringify({ status, runner_seen_at: online ? new Date().toISOString() : null }),
  })
  expect(response.ok).toBe(true)
}

test('the menu lets only an owner queue the importer and see completion', async ({ browser, page }) => {
  const friend = await browser.newContext()
  try {
    await worker('idle', true)
    const visitor = await friend.newPage()
    await visitor.goto(addPerson(fruit('Erik')))
    await visitor.getByRole('button', { name: /^Menu:/ }).click()
    await expect(visitor.getByRole('dialog')).toBeVisible()
    await expect(visitor.getByRole('button', { name: 'Sync Discord' })).toHaveCount(0)

    await page.goto(addPerson(fruit('Kayısı'), { owner: true }))
    await page.getByRole('button', { name: /^Menu:/ }).click()
    const menu = page.getByRole('dialog', { name: 'Menu' })
    const sync = menu.getByRole('button', { name: 'Sync Discord' })
    await sync.click()
    await expect(menu.getByRole('status')).toHaveText('Queued')
    await expect(sync).toBeDisabled()
    await worker('done', true)
    await expect(menu.getByRole('status')).toHaveText(/Sync finished/)
    await expect(sync).toBeEnabled()
  } finally {
    await friend.close()
    await worker('idle', false)
  }
})
