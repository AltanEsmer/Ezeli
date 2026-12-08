import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { addPerson, apiUrl, fruit, ownerCommand, secretKey, stageDate } from './support.ts'

test('on a phone both AI tools work, source memories open and rate limits leave the archive usable', async ({ page }) => {
  const name = fruit('AI Picnic')
  const folder = 'tests/fixtures/whatsapp-iphone'
  const imported = ownerCommand(['import', `${folder}/gather`, '--people', `${folder}/people.json`,
    '--timezone', 'Europe/Istanbul', '--chat', name, '--before', '60', '--after', '120'])
  expect(imported.status, imported.stderr).toBe(0)
  const admin = createClient(apiUrl, secretKey)
  const { data, error } = await admin.from('memories')
    .select('key, photos(message_id, seq), chats!inner(name)').eq('chats.name', name)
  expect(error).toBeNull()
  const memory = data?.find((row) => row.photos.length > 1)
  expect(memory).toBeDefined()
  const photos = memory!.photos.sort((a, b) => a.seq - b.seq)
  const path = `/m/${encodeURIComponent(memory!.key)}`
  const storyBodies: unknown[] = []
  let questions = 0

  await page.route('**/functions/v1/what-if**', async (route) => {
    const body = route.request().postDataJSON()
    storyBodies.push(body)
    if (storyBodies.length === 2) return route.fulfill({ status: 502, json: { error: 'generation_failed' } })
    await route.fulfill({ json: { photoId: body.photoId, title: 'Ya termos zamanı durdursaydı?', story: 'Kurmaca piknik hikâyesi.' } })
  })

  await page.route('**/functions/v1/archive-assistant**', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ question: 'Piknikte ne içtik?' })
    questions += 1
    if (questions > 1) {
      return route.fulfill({
        status: 429, headers: { 'Retry-After': '4', 'Access-Control-Expose-Headers': 'Retry-After' }, json: { error: 'rate_limited' },
      })
    }
    await route.fulfill({ json: { answer: 'Tarçınlı elma çayı içtik.', sourceMemoryKeys: [memory!.key] } })
  })

  await page.goto(addPerson(fruit('AI Reader')))
  await expect(stageDate(page)).toBeVisible()
  await page.goto(path)
  expect(new URL(page.url()).pathname).toBe(path)
  await page.getByText('What if?', { exact: true }).click()
  await expect(page.getByText('Generating sends your premise and the selected photo’s thumbnail to Groq.')).toBeVisible()
  await page.getByRole('button', { name: 'Generate story' }).click()
  await expect(page.getByRole('heading', { name: 'Ya termos zamanı durdursaydı?' })).toBeVisible()
  expect(storyBodies[0]).toEqual({ photoId: photos[0]!.message_id })

  await page.getByRole('group', { name: 'Photos' }).getByRole('button', { name: 'Open photo 2' }).click()
  const premise = 'Ya termos bir harita saklasaydı?'
  await page.getByLabel('What if? (optional)').fill(premise)
  await page.getByRole('button', { name: 'Generate story' }).click()
  await expect(page.getByRole('alert')).toHaveText('Could not load')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Kurmaca piknik hikâyesi.')).toBeVisible()
  expect(storyBodies.slice(1)).toEqual(Array(2).fill({ photoId: photos[1]!.message_id, question: premise }))

  await page.goto('/search')
  const ask = async () => {
    await page.getByText('Archive assistant', { exact: true }).click()
    await expect(page.getByText('Asking sends your question and matching archive excerpts with author names to Groq.')).toBeVisible()
    await page.getByLabel('Ask about your memories').fill('Piknikte ne içtik?')
    await page.getByRole('button', { name: 'Ask', exact: true }).click()
  }
  await ask()
  await expect(page.getByText('Tarçınlı elma çayı içtik.')).toBeVisible()
  await page.getByRole('link', { name: 'Open source memory 1' }).click()
  await expect(page.getByText(name, { exact: true })).toBeVisible()

  await page.goto('/search')
  await ask()
  await expect(page.getByRole('status')).toHaveText(/AI is busy\. Try again in [1-4]s\./)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeDisabled()
  await page.getByRole('link', { name: 'Ezeli', exact: true }).click()
  await page.goto(path)
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  expect(questions).toBe(2)
})
