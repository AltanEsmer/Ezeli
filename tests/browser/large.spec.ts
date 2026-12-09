// The timeline with a few thousand memories behind it (large.setup.ts). The search results (the one
// list left) hold only the memories near the screen however far the friend goes, every memory is
// reached once and in order, and coming back from a memory returns to it; the strip and a person's
// scope count, place and step through thousands. What is expected is read from the database, never
// counted by hand.
import { type Page, expect, test } from '@playwright/test'
import { localStack } from '../stack.ts'
import { large } from './large.ts'
import { addPerson, bars, crumbs, dots, fruit, newer, openResults, openWide, position, scopeButton, stageDate, track, yearButton } from './support.ts'

test.setTimeout(300_000)

const stack = localStack()
const memories = (page: Page) => page.getByRole('article')
// The most memories (and photos) the page may hold at once: a screen or two of them, not thousands.
const MOST_MEMORIES = 80
const MOST_PHOTOS = 120

// The long list is the search results for a word of every memory of the chat ("Anı 17 öncesi").
async function open(page: Page, name = fruit('Karpuz')) {
  await openResults(page, 'Anı', addPerson(name))
}

// Scrolls the whole way in one direction, a bit less than the part of the page that is held at a
// time, and returns every memory met, in the order of the screen, with the most held at once.
// It stops the test at once if a memory is doubled in the page or a month's heading comes back.
async function sweep(page: Page, direction: 'down' | 'up') {
  return page.evaluate(async (way) => {
    const frames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
    const order: string[] = []
    const seen = new Set<string>()
    let mostMemories = 0
    let mostPhotos = 0
    let steady = 0
    let before = ''
    for (let step = 0; step < 6000; step += 1) {
      const keys = [...document.querySelectorAll<HTMLElement>('article[data-key]')].map((card) => card.dataset.key!)
      if (new Set(keys).size !== keys.length) throw new Error('a memory is in the page twice')
      const months = [...document.querySelectorAll<HTMLElement>('section[data-month]')].map((section) => section.dataset.month!).filter((month, i, all) => month !== all[i - 1])
      if (new Set(months).size !== months.length) throw new Error(`a month comes back: ${months.join(' ')}`)
      mostMemories = Math.max(mostMemories, keys.length)
      mostPhotos = Math.max(mostPhotos, document.querySelectorAll('img').length)
      const fresh = keys.filter((key) => !seen.has(key))
      for (const key of fresh) seen.add(key)
      if (way === 'down') order.push(...fresh)
      else order.unshift(...fresh)

      const atEnd = way === 'down' ? scrollY + innerHeight >= document.documentElement.scrollHeight - 4 : scrollY <= 0
      const now = `${document.documentElement.scrollHeight}:${keys.length}:${seen.size}`
      steady = atEnd && now === before ? steady + 1 : 0
      before = now
      if (steady >= 5) break
      scrollBy(0, way === 'down' ? 2500 : -2500)
      // Wait until what is held has stopped changing: the memories near the screen are in the page.
      let held = -1
      for (let calm = 0, waited = 0; calm < 3 && waited < 100; waited += 1) {
        await frames()
        await pause(10)
        const now = document.querySelectorAll('article').length
        calm = now === held && !document.querySelector('[role="status"]') ? calm + 1 : 0
        held = now
      }
    }
    return { order, mostMemories, mostPhotos }
  }, direction)
}

function differs(found: string[], expected: string[]): string {
  const at = expected.findIndex((key, i) => found[i] !== key)
  return at < 0 && found.length === expected.length ? 'same' : `first difference at ${at} of ${expected.length} (found ${found.length}): expected ${expected.slice(at, at + 3)}, found ${found.slice(at, at + 3)}`
}

test('coming back from a memory returns to it, though it is far from the first', async ({ page }) => {
  await open(page)
  // Scroll on a long way, to a memory that is neither the first of its page nor on screen at the top.
  for (let i = 0; i < 6; i += 1) {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(250)
  }
  await memories(page).nth(6).scrollIntoViewIfNeeded()
  const card = memories(page).nth(6)
  const key = await card.getAttribute('data-key')
  const date = await card.getByRole('heading').textContent()

  await card.getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(date!)
  await page.goBack()
  const same = page.locator(`article[data-key="${key}"]`)
  await expect(same).toBeInViewport({ ratio: 0.5 })
  expect(await memories(page).count()).toBeLessThan(MOST_MEMORIES)

  // By the button too, and the memories above and below it load as they are reached.
  await same.getByRole('link').click()
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.locator(`article[data-key="${key}"]`)).toBeInViewport({ ratio: 0.5 })
  await page.evaluate(() => scrollBy(0, -5000))
  await expect.poll(() => memories(page).count()).toBeGreaterThan(0)
})

test('says so when a page cannot be loaded, and loads it when tried again', async ({ page }) => {
  await open(page)
  const alert = page.getByRole('alert')
  const pages = '**/rest/v1/rpc/search_memories_with_matches'

  // More below fails: one line and a button, then the same page loads.
  await page.route(pages, (route) => route.abort())
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await expect(alert).toContainText('Could not load')
  const before = await page.locator('[data-chunk]').count()
  await page.unroute(pages)
  await alert.getByRole('button', { name: 'Try again' }).click()
  await expect(alert).toHaveCount(0)
  await expect.poll(() => page.locator('[data-chunk]').count()).toBeGreaterThan(before)
})

// A table of the database, all its rows (read with the owners' key, never through the functions the screen uses).
async function read<T>(path: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const found = await fetch(`${stack.apiUrl}/rest/v1/${path}&limit=1000&offset=${from}`, { headers: { apikey: stack.secretKey } })
    const page = (await found.json()) as T[]
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}

// The memories a person took part in, in the timeline's order (newest first): memories where they sent
// a photo or a message.
async function expectedPersonKeys(slug: string): Promise<string[]> {
  const [who] = await read<{ id: string }>(`people?select=id&slug=eq.${slug}`)
  const took = new Set<string>()
  for (const table of ['messages', 'photos']) {
    for (const row of await read<{ memory_id: string }>(`${table}?select=memory_id&person_id=eq.${who!.id}&order=id`)) took.add(row.memory_id)
  }
  const all = await read<{ id: string; key: string }>('timeline?select=id,key&order=local_at.desc,key.desc')
  return all.filter((row) => took.has(row.id)).map((row) => row.key)
}

test('the search results scroll through every memory of the chat once and in order, with few in the page', async ({ page }) => {
  const [chat] = await read<{ id: string }>(`chats?select=id&name=eq.${encodeURIComponent(large.chat)}`)
  const mine = new Set((await read<{ key: string }>(`memories?select=key&chat_id=eq.${chat!.id}`)).map((row) => row.key))
  const expected = (await archive()).filter((row) => mine.has(row.key)).map((row) => row.key).reverse()
  expect(expected.length).toBe(large.memories)
  await open(page)

  const { order, mostMemories, mostPhotos } = await sweep(page, 'down')
  // Words of other chats may also be found; the chat's own memories come once each and in order.
  expect(differs(order.filter((key) => mine.has(key)), expected)).toBe('same')
  expect(mostMemories).toBeLessThan(MOST_MEMORIES)
  expect(mostPhotos).toBeLessThan(MOST_PHOTOS)
})

test("a person's scope counts, places and steps through only their memories, though thousands lie around them", async ({ browser }) => {
  const expected = await expectedPersonKeys('limon')
  const all = await archive()
  expect(expected.length).toBeGreaterThan(large.memories / 2)
  expect(expected.length).toBeLessThan(all.length)
  const n = spaced(expected.length)
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
  await expect(stageDate(page)).toBeVisible()

  // Chosen on the stage: both numbers of the count are in the scope, and so are the bars and the header.
  await scopeButton(page, 'Limon').click()
  await expect(position(page, `${n} of ${n}`)).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/m/${expected[0]}\\?of=limon$`))
  await expect(page.getByRole('banner').getByText(new RegExp(`^In ${n} of ${spaced(all.length)} memories, [\\d,]+ photos sent$`))).toBeVisible()
  await expect(bars(page)).toHaveCount(96)
  const counts = await bars(page).evaluateAll((each) => each.map((bar) => Number(bar.getAttribute('data-count'))))
  expect(counts.reduce((a, b) => a + b, 0)).toBe(expected.length)

  // Older steps through their memories only, one by one.
  for (const [i, key] of expected.slice(1, 4).entries()) {
    await page.getByRole('button', { name: 'Older memory' }).click()
    await expect(page).toHaveURL(new RegExp(`/m/${key}\\?of=limon$`))
    await expect(position(page, `${spaced(expected.length - 1 - i)} of ${n}`)).toBeVisible()
  }
  // The ends of the track are the ends of the scope.
  await track(page).focus()
  await page.keyboard.press('Home')
  await expect(page).toHaveURL(new RegExp(`/m/${expected.at(-1)}\\?of=limon$`))
  await expect(position(page, `1 of ${n}`)).toBeVisible()
  await page.keyboard.press('End')
  await expect(page).toHaveURL(new RegExp(`/m/${expected[0]}\\?of=limon$`))
  // A press in the middle lands on one of theirs, and its number is its place among theirs.
  const box = (await track(page).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect.poll(() => new URL(page.url()).pathname).not.toBe(`/m/${expected[0]}`)
  const key = new URL(page.url()).pathname.slice(3)
  expect(expected).toContain(key)
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow', String(expected.length - expected.indexOf(key)))
  await context.close()
})

// Every memory of the timeline in the order the arrows step through (the clock time, then the key),
// read from the view itself with the owners' key, never through the functions the strip uses.
async function archive(): Promise<{ key: string; local_at: string }[]> {
  const rows: { key: string; local_at: string }[] = []
  for (let from = 0; ; from += 1000) {
    const read = await fetch(`${stack.apiUrl}/rest/v1/timeline?select=key,local_at&order=local_at.asc,key.asc&limit=1000&offset=${from}`, { headers: { apikey: stack.secretKey } })
    const page = (await read.json()) as typeof rows
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}
const spaced = (n: number) => new Intl.NumberFormat('en-US').format(n)

test('the strip draws the whole archive: the total, a bar for each slice, a button for each year; a press in a year lands in that year', async ({ browser }) => {
  const all = await archive()
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
  await expect(position(page, `${spaced(all.length)} of ${spaced(all.length)}`)).toBeVisible()
  await expect(page.getByRole('banner').getByText(`${spaced(all.length)} memories since January 2017`)).toBeVisible()
  await expect(bars(page)).toHaveCount(96)
  const counts = await bars(page).evaluateAll((each) => each.map((bar) => Number(bar.getAttribute('data-count'))))
  expect(counts.reduce((a, b) => a + b, 0)).toBe(all.length)
  expect(counts.filter((n) => n > 0).length).toBeGreaterThan(90)

  // One button for each year, and the counts under their names add up to the archive.
  const names = await page.getByRole('button', { name: /^\d{4}, / }).evaluateAll((each) => each.map((button) => button.getAttribute('aria-label')!))
  expect(names.length).toBeGreaterThanOrEqual(large.years)
  const named = names.map((name) => Number(name.split(', ')[1]!.replace(/\D/g, '')))
  expect(named.reduce((a, b) => a + b, 0)).toBe(all.length)

  // A press at the middle of 2019 lands in 2019.
  const time = (at: string) => Date.parse(`${at}Z`)
  const from = time(all[0]!.local_at)
  const span = time(all[all.length - 1]!.local_at) + 1000 - from
  const box = (await track(page).boundingBox())!
  await page.mouse.click(box.x + box.width * ((Date.UTC(2019, 6, 1) - from) / span), box.y + box.height / 2)
  await expect(stageDate(page)).toContainText('2019')
  const reached = (await page.getByRole('slider').getAttribute('aria-valuenow'))!
  const expectedAt = all[Number(reached) - 1]!.local_at
  expect(expectedAt.slice(0, 4)).toBe('2019')

  // A year button looks closer: from a memory of another year it opens the first memory of the year, and the one before it is of the year before.
  await yearButton(page, '2020').click()
  await expect(stageDate(page)).toContainText('2020')
  const first = all.findIndex((row) => row.local_at.startsWith('2020'))
  await expect(position(page, `${spaced(first + 1)} of ${spaced(all.length)}`)).toBeVisible()
  await page.getByRole('button', { name: 'Older memory' }).click()
  await expect(stageDate(page)).toContainText('2019')

  // The strip followed the memory to 2019 when it stepped out of 2020. Back to all years first: then the
  // ends of the track are the ends of the archive.
  await crumbs(page).getByRole('button', { name: 'All years' }).click()
  await track(page).focus()
  await page.keyboard.press('Home')
  await expect(position(page, `1 of ${spaced(all.length)}`)).toBeVisible()
  await page.keyboard.press('End')
  await expect(position(page, `${spaced(all.length)} of ${spaced(all.length)}`)).toBeVisible()
  await context.close()
})

test('a year back by key moves at least one memory, even when the nearest memory to that date is the one on show', async ({ browser }) => {
  const all = await archive()
  const index = all.length >> 1
  const here = all[index]!
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
  await expect(stageDate(page)).toBeVisible()
  await page.goto(`/m/${here.key}`)
  await expect(position(page, `${spaced(index + 1)} of ${spaced(all.length)}`)).toBeVisible()
  // This archive has no gap of years, so the database's answer is replaced: the nearest is the one on show.
  await page.route(/\/rpc\/timeline_place/, async (route) => {
    if (!(route.request().postDataJSON() as { p_at?: string }).p_at) return route.continue()
    await route.fulfill({ json: { key: here.key, at: here.local_at, position: index + 1 } })
  })
  await track(page).focus()
  await page.keyboard.press('PageUp')
  await expect(position(page, `${spaced(index)} of ${spaced(all.length)}`)).toBeVisible()
  await context.close()
})

test('on a phone the year buttons of eleven years lie side by side, none over another', async ({ page }) => {
  await page.goto(addPerson(fruit('Karpuz')))
  await expect(track(page)).toBeVisible()
  const edges = await page.getByRole('button', { name: /^\d{4}, / }).evaluateAll((all) => all.map((button) => { const box = button.getBoundingClientRect(); return [box.left, box.right] as const }))
  expect(edges.length).toBeGreaterThanOrEqual(large.years)
  for (const [i, [left, right]] of edges.entries()) {
    expect(right).toBeGreaterThan(left)
    if (edges[i + 1]) expect(right).toBeLessThanOrEqual(edges[i + 1]![0] + 0.5)
  }
  const box = (await track(page).boundingBox())!
  expect(edges[0]![0]).toBeGreaterThanOrEqual(box.x - 0.5)
  expect(edges[edges.length - 1]![1]).toBeLessThanOrEqual(box.x + box.width + 0.5)
})

test('memories at one and the same moment are stepped through, counted and placed in one order', async ({ browser }) => {
  const all = await archive()
  const moment = '2020-06-15T12:00:00'
  const ties = all.map((row, index) => ({ ...row, index })).filter((row) => row.local_at === moment)
  expect(ties.length).toBeGreaterThanOrEqual(large.ties)
  const { context, page } = await openWide(browser, addPerson(fruit('Karpuz')))
  await expect(stageDate(page)).toBeVisible()
  const total = spaced(all.length)

  // Opened by address, each one has its place in the order of the keys.
  for (const tie of [ties[0]!, ties[ties.length >> 1]!, ties[ties.length - 1]!]) {
    await page.goto(`/m/${tie.key}`)
    await expect(position(page, `${spaced(tie.index + 1)} of ${total}`)).toBeVisible()
  }

  // Newer steps through all of them, one by one, and the count goes up by one each time.
  await page.goto(`/m/${ties[0]!.key}`)
  await expect(position(page, `${spaced(ties[0]!.index + 1)} of ${total}`)).toBeVisible()
  for (const tie of ties.slice(1)) {
    await newer(page).click()
    await expect(page).toHaveURL(new RegExp(`/m/${tie.key}$`))
    await expect(position(page, `${spaced(tie.index + 1)} of ${total}`)).toBeVisible()
  }
  // And the keys on the track walk back through them in the same order.
  await track(page).focus()
  for (const [walked, tie] of ties.slice(0, -1).reverse().entries()) {
    await page.keyboard.press('ArrowLeft')
    await expect(page).toHaveURL(new RegExp(`/m/${tie.key}$`))
    await expect(position(page, `${spaced(tie.index + 1)} of ${total}`)).toBeVisible()
    // They share their date, so a screen reader is told the count too: each notice differs.
    if (walked < 2) await expect(page.getByRole('status')).toHaveText(new RegExp(`June 15, 2020, ${spaced(tie.index + 1)} of ${total}$`))
  }
  // A press on the moment itself lands on one of them.
  const first = all[0]!.local_at
  const last = all[all.length - 1]!.local_at
  const time = (at: string) => Date.parse(`${at}Z`)
  const box = (await track(page).boundingBox())!
  await page.mouse.click(box.x + box.width * ((time(moment) - time(first)) / (time(last) + 1000 - time(first))), box.y + box.height / 2)
  await expect(stageDate(page)).toContainText('June')
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', /June (14|15|16), 2020/)
  await context.close()
})

test('every year and month of eleven years is reached on a phone, and a month shows its memories as dots in order', async ({ page }) => {
  const all = await archive()
  await page.goto(addPerson(fruit('Karpuz')))
  await expect(track(page)).toBeVisible()
  const years = [...new Set(all.map((row) => row.local_at.slice(0, 4)))]
  expect(years.length).toBeGreaterThanOrEqual(large.years)
  for (const year of years) {
    if (await crumbs(page).count()) await crumbs(page).getByRole('button', { name: 'All years' }).click()
    const inYear = all.filter((row) => row.local_at.startsWith(year))
    await page.getByRole('button', { name: new RegExp(`^${year}, `) }).click()
    await expect(page).toHaveURL(new RegExp(`in=${year}$`))
    // A year of this archive holds far more than 80 memories: bars only, a button for each month.
    expect(inYear.length).toBeGreaterThan(80)
    await expect(dots(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^\w+ \d{4}, \d+ memories$/ })).toHaveCount(12)
  }

  // A month: a dot for each of its memories, in the order of their dates, and the first dot is the first memory.
  const month = '2019-07'
  const inMonth = all.filter((row) => row.local_at.startsWith(month))
  expect(inMonth.length).toBeGreaterThan(5)
  expect(inMonth.length).toBeLessThanOrEqual(80)
  await crumbs(page).getByRole('button', { name: 'All years' }).click()
  await page.getByRole('button', { name: /^2019, / }).click()
  await page.getByRole('button', { name: new RegExp(`^July 2019, ${inMonth.length} memories$`) }).click()
  await expect(page).toHaveURL(new RegExp(`in=${month}$`))
  await expect(dots(page)).toHaveCount(inMonth.length)
  await expect(bars(page)).toHaveCount(31)
  const dates = await dots(page).evaluateAll((each) => each.map((dot) => dot.getAttribute('aria-label')!.split(', ').slice(1, 3).join(', ')))
  const expected = inMonth.map((row) => new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${row.local_at}Z`)))
  expect(dates).toEqual(expected)
  // The last dot of the month opens the last memory of it, and Newer leaves for August: the strip follows.
  await dots(page).last().click({ force: true })
  await expect(page).toHaveURL(new RegExp(`/m/${inMonth.at(-1)!.key}\\?in=${month}$`))
  await newer(page).click()
  await expect(page).toHaveURL(/in=2019-08$/)
})
