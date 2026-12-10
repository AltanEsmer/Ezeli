// Keep, at the import seam: who may do what with the table of keeps, asked of the database directly with
// a friend's token, another friend's, no token and a token whose session has ended; that a keep survives
// a second import and a regroup; that hiding a memory takes it from everyone's kept set; and the four
// functions of the timeline in the Kept scope (`p_person` = '_kept': the caller's own keeps).
import { spawnSync } from 'node:child_process'
import { beforeAll, expect, test, vi } from 'vitest'
import { fresh, freshPeople, ezeli, importChat, owner, rows, signedInAs, stack, storedChat, visitor } from './support.ts'

vi.setConfig({ testTimeout: 30_000 })

type Memory = { id: string; key: string; at: string }
let chat: string
let memories: Memory[]
const KEPT = '_kept'

// The weekend chat, split by a small photo gap into three memories (the first one is two).
beforeAll(async () => {
  chat = fresh('Kaş Tatili')
  expect(importChat(chat, { extra: ['--photo-gap', '5'] }).status).toBe(0)
  memories = await rows<Memory>(owner.from('memories').select('id, key, at').eq('chat_id', (await storedChat(chat))!.id as string).order('at'))
  expect(memories).toHaveLength(3)
})

type Friend = Awaited<ReturnType<typeof signedInAs>>
const keep = (friend: Friend, memory: Memory) => friend.from('keeps').insert({ memory_id: memory.id })
const mine = async (friend: Friend) => (await rows<{ memory_id: string }>(friend.from('keeps').select('memory_id'))).map((row) => row.memory_id).sort()
const idOf = async (friend: Friend) => (await friend.rpc('current_person')).data![0]!.id as string
// The keeps of a memory that the owners' own view (secret key) holds, for one person.
const stored = (memory: Memory, person: string) => rows<{ person_id: string }>(owner.from('keeps').select('person_id').eq('memory_id', memory.id).eq('person_id', person))

test('a signed-in person adds, reads and removes their own keeps, and the database says when', async () => {
  const friend = await signedInAs(fresh('Limon'))

  const added = await friend.from('keeps').insert({ memory_id: memories[0]!.id }).select('person_id, memory_id, created_at').single()

  expect(added.error).toBeNull()
  expect(added.data!.person_id).toBe(await idOf(friend))
  expect(Date.now() - Date.parse(added.data!.created_at)).toBeLessThan(60_000)
  expect(await mine(friend)).toEqual([memories[0]!.id])
  const removed = await friend.from('keeps').delete().eq('memory_id', memories[0]!.id).select('memory_id')
  expect(removed.data).toHaveLength(1)
  expect(await mine(friend)).toEqual([])
})

test('nobody reads, removes or adds the keeps of another person', async () => {
  const friend = await signedInAs(fresh('Limon'))
  const other = await signedInAs(fresh('Karpuz'))
  expect((await keep(friend, memories[0]!)).error).toBeNull()

  // The other sees none of it, can neither remove it nor keep for the first person.
  expect(await mine(other)).toEqual([])
  const removed = await other.from('keeps').delete().eq('memory_id', memories[0]!.id).select('memory_id')
  expect(removed.data ?? []).toEqual([])
  const forged = await other.from('keeps').insert({ memory_id: memories[1]!.id, person_id: await idOf(friend) })
  const dated = await other.from('keeps').insert({ memory_id: memories[1]!.id, created_at: '2020-01-01T00:00:00Z' })
  expect(forged.error).not.toBeNull()
  expect(dated.error).not.toBeNull()
  expect(await rows(owner.from('keeps').select('id').eq('memory_id', memories[1]!.id).eq('person_id', await idOf(friend)))).toEqual([])
  // Nor change one.
  await other.from('keeps').update({ memory_id: memories[2]!.id }).eq('memory_id', memories[0]!.id)
  expect(await mine(friend)).toEqual([memories[0]!.id])
  // The owners' own view (secret key) still holds it: it is the other person's token that sees nothing.
  expect(await stored(memories[0]!, await idOf(friend))).toHaveLength(1)
})

test('a person keeps a memory once, and only one that is there', async () => {
  const friend = await signedInAs(fresh('Limon'))
  expect((await keep(friend, memories[1]!)).error).toBeNull()

  const again = await keep(friend, memories[1]!)
  const missing = await friend.from('keeps').insert({ memory_id: '00000000-0000-4000-8000-000000000000' })

  expect(again.error?.code).toBe('23505')
  expect(missing.error).not.toBeNull()
  expect(await mine(friend)).toEqual([memories[1]!.id])
})

test('without a session nothing is read, added or removed', async () => {
  const friend = await signedInAs(fresh('Limon'))
  expect((await keep(friend, memories[2]!)).error).toBeNull()
  const guest = visitor()

  expect((await guest.from('keeps').select('*')).data ?? []).toEqual([])
  expect((await guest.from('keeps').insert({ memory_id: memories[0]!.id })).error).not.toBeNull()
  await guest.from('keeps').delete().eq('memory_id', memories[2]!.id)

  expect(await mine(friend)).toEqual([memories[2]!.id])
})

test('a person whose link was replaced can do nothing with keeps at once', async () => {
  const name = fresh('Limon')
  const friend = await signedInAs(name)
  const person = await idOf(friend)
  expect((await keep(friend, memories[0]!)).error).toBeNull()
  const replaced = spawnSync('node', ['cli/ezeli.ts', 'person', 'relink', '--name', name], {
    encoding: 'utf8',
    env: { ...process.env, SUPABASE_URL: stack.apiUrl, SUPABASE_SECRET_KEY: stack.secretKey, EZELI_APP_URL: stack.appUrl },
  })
  expect(replaced.status).toBe(0)

  expect((await friend.from('keeps').select('*')).data ?? []).toEqual([])
  expect((await keep(friend, memories[1]!)).error).not.toBeNull()
  await friend.from('keeps').delete().eq('memory_id', memories[0]!.id)
  expect(await stored(memories[0]!, person)).toHaveLength(1)
})

test('keeps stay where they are when the same export is imported again', async () => {
  const name = fresh('Kaş Tatili')
  const people = freshPeople()
  importChat(name, { people })
  const first = await rows<{ id: string }>(owner.from('memories').select('id').eq('chat_id', (await storedChat(name))!.id as string).order('at'))
  const friend = await signedInAs(fresh('Limon'))
  expect((await friend.from('keeps').insert({ memory_id: first[0]!.id })).error).toBeNull()

  expect(importChat(name, { people }).status).toBe(0)

  expect(await mine(friend)).toEqual([first[0]!.id])
})

test('keeps survive a regroup: a keep on a memory that disappears moves to the memory that now holds its first photo, once per person', async () => {
  const name = fresh('Kaş Tatili')
  const people = freshPeople()
  importChat(name, { people })
  const chatId = (await storedChat(name))!.id as string
  const memoriesOf = () => rows<{ id: string; key: string; at: string }>(owner.from('memories').select('id, key, at').eq('chat_id', chatId).order('at'))
  const original = await memoriesOf()
  expect(importChat(name, { people, extra: ['--photo-gap', '5'] }).status).toBe(0)
  const split = (await memoriesOf()).find((m) => !original.some((o) => o.key === m.key))!
  // One friend keeps the new memory; another keeps it and the memory it will be joined into.
  const alone = await signedInAs(fresh('Limon'))
  const both = await signedInAs(fresh('Karpuz'))
  expect((await alone.from('keeps').insert({ memory_id: split.id })).error).toBeNull()
  expect((await both.from('keeps').insert({ memory_id: split.id })).error).toBeNull()
  expect((await both.from('keeps').insert({ memory_id: original[0]!.id })).error).toBeNull()

  // The numbers join them again: the new memory disappears, its keeps go to the memory that holds its first photo.
  const joined = importChat(name, { people })

  expect(joined.status, joined.err).toBe(0)
  expect(joined.err).not.toMatch(/followsMemory/)
  expect((await memoriesOf()).map((m) => m.id)).toEqual(original.map((m) => m.id))
  expect(await mine(alone)).toEqual([original[0]!.id])
  expect(await mine(both)).toEqual([original[0]!.id])
})

test('hiding a memory removes it from every person’s kept set, and the chat can be imported again', async () => {
  const name = fresh('Gizli Ağ')
  const people = freshPeople()
  importChat(name, { people })
  const [first, second] = await rows<Memory>(owner.from('memories').select('id, key, at').eq('chat_id', (await storedChat(name))!.id as string).order('at'))
  const friend = await signedInAs(fresh('Limon'))
  const other = await signedInAs(fresh('Karpuz'))
  for (const who of [friend, other]) {
    expect((await keep(who, first!)).error).toBeNull()
    expect((await keep(who, second!)).error).toBeNull()
  }
  const strip = async (who: Friend) => ((await who.rpc('timeline_strip', { p_person: KEPT })).data as { total: number }).total
  expect(await strip(friend)).toBe(2)

  // The memory of 15 July has one photo: hiding it removes the memory.
  const hidden = ezeli(['hide', second!.key])
  expect(hidden.out).toMatch(/1 memory and 0 comments removed/)

  for (const who of [friend, other]) {
    expect(await mine(who)).toEqual([first!.id])
    expect(await strip(who)).toBe(1)
  }
  expect(await rows(owner.from('keeps').select('id').eq('memory_id', second!.id))).toEqual([])
  expect(importChat(name, { people }).status).toBe(0)
})

test('the four timeline functions work in the Kept scope for the caller’s own keeps only', async () => {
  const friend = await signedInAs(fresh('Limon'))
  const other = await signedInAs(fresh('Karpuz'))
  const [one, two, three] = memories as [Memory, Memory, Memory]
  expect((await keep(friend, one)).error).toBeNull()
  expect((await keep(friend, three)).error).toBeNull()
  expect((await keep(other, two)).error).toBeNull()
  const local = async (memory: Memory) => ((await owner.from('timeline').select('local_at').eq('key', memory.key).single()).data!.local_at as string)

  // The strip: counts, the ends and the dots of the caller's keeps, each one named as kept.
  const strip = (await friend.rpc('timeline_strip', { p_person: KEPT })).data as { total: number; first: { key: string; position: number }; last: { key: string; position: number }; memories: { key: string; kept: boolean }[]; counts: number[] }
  expect(strip.total).toBe(2)
  expect(strip.first).toMatchObject({ key: one.key, position: 1 })
  expect(strip.last).toMatchObject({ key: three.key, position: 2 })
  expect(strip.memories.map((m) => [m.key, m.kept])).toEqual([[one.key, true], [three.key, true]])
  expect(strip.counts.reduce((a, b) => a + b, 0)).toBe(2)
  const theirs = (await other.rpc('timeline_strip', { p_person: KEPT })).data as { total: number; memories: { key: string }[] }
  expect(theirs.memories.map((m) => m.key)).toEqual([two.key])

  // The place: a kept memory is itself, a memory that is not kept is the nearest older one that is.
  const place = async (who: Friend, key: string) => (await who.rpc('timeline_place', { p_key: key, p_person: KEPT })).data as { key: string; position: number } | null
  expect(await place(friend, three.key)).toMatchObject({ key: three.key, position: 2 })
  expect(await place(friend, two.key)).toMatchObject({ key: one.key, position: 1 })
  expect(await place(other, one.key)).toMatchObject({ key: two.key, position: 1 })
  const near = (await friend.rpc('timeline_place', { p_at: await local(two), p_person: KEPT })).data as { key: string }
  expect([one.key, three.key]).toContain(near.key)

  // The pages: newest first, then older, and the other way.
  const page = async (who: Friend, args: Record<string, unknown>) => ((await who.rpc('timeline_page', { p_limit: 10, p_person: KEPT, ...args })).data as { key: string }[]).map((row) => row.key)
  expect(await page(friend, { p_newer: false, p_at: null, p_key: null })).toEqual([three.key, one.key])
  expect(await page(friend, { p_newer: true, p_at: null, p_key: null })).toEqual([one.key, three.key])
  expect(await page(friend, { p_newer: true, p_at: await local(one), p_key: one.key })).toEqual([three.key])
  expect(await page(other, { p_newer: false, p_at: null, p_key: null })).toEqual([two.key])

  // The detail: whether the caller kept it, and its neighbours among the kept ones.
  const detail = async (who: Friend, key: string, scope?: string) => (await who.rpc('memory_detail', { p_key: key, p_person: scope ?? null })).data as { kept: boolean; before: string | null; after: string | null }
  expect(await detail(friend, one.key)).toMatchObject({ kept: true })
  expect(await detail(friend, two.key)).toMatchObject({ kept: false })
  expect(await detail(other, two.key)).toMatchObject({ kept: true })
  expect(await detail(friend, one.key, KEPT)).toMatchObject({ kept: true, before: null, after: three.key })
  expect(await detail(friend, two.key, KEPT)).toMatchObject({ kept: false, before: one.key, after: three.key })
})

test('the Kept scope is nothing for a visitor and for a person whose session has ended, and the old calls still work', async () => {
  const name = fresh('Limon')
  const friend = await signedInAs(name)
  expect((await keep(friend, memories[0]!)).error).toBeNull()
  const guest = visitor()
  const calls = [
    ['timeline_strip', { p_person: KEPT }],
    ['timeline_place', { p_key: memories[0]!.key, p_person: KEPT }],
    ['memory_detail', { p_key: memories[0]!.key, p_person: KEPT }],
    ['timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 10, p_person: KEPT }],
  ] as const
  // A visitor may not call them at all.
  for (const [fn, args] of calls) expect((await guest.rpc(fn, args)).error, fn).not.toBeNull()
  // The old calls (no scope) still mean everyone, as before.
  expect(((await friend.rpc('timeline_strip', {})).data as { total: number }).total).toBeGreaterThanOrEqual(3)
  expect(((await friend.rpc('timeline_strip', { p_from: null, p_to: null, p_slices: 10 })).data as { counts: number[] }).counts).toHaveLength(10)
  expect((await friend.rpc('memory_detail', { p_key: memories[0]!.key })).data).not.toBeNull()
  expect((await friend.rpc('timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 1 })).data).toHaveLength(1)

  const replaced = spawnSync('node', ['cli/ezeli.ts', 'person', 'relink', '--name', name], {
    encoding: 'utf8',
    env: { ...process.env, SUPABASE_URL: stack.apiUrl, SUPABASE_SECRET_KEY: stack.secretKey, EZELI_APP_URL: stack.appUrl },
  })
  expect(replaced.status).toBe(0)
  // An ended session reads nothing: no count, no place, no memory, no page.
  expect(((await friend.rpc('timeline_strip', { p_person: KEPT })).data as { total: number }).total).toBe(0)
  expect((await friend.rpc('timeline_place', { p_key: memories[0]!.key, p_person: KEPT })).data).toBeNull()
  expect((await friend.rpc('memory_detail', { p_key: memories[0]!.key, p_person: KEPT })).data).toBeNull()
  expect((await friend.rpc('timeline_page', { p_newer: false, p_at: null, p_key: null, p_limit: 10, p_person: KEPT })).data).toEqual([])
})
