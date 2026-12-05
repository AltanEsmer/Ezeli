// Owner commands for hiding (docs/hiding.md). `memory` lists what a memory holds, numbered; `hide`
// writes marks for one item or the whole memory and applies them; `hidden` lists the marks,
// numbered; `show` removes a mark. The numbers are printed to the owner's terminal only.
import { adminClient, type Db } from './supabase.ts'
import { applyMarks, codeKey, codeOf, kindOf, loadMarks, matched, photoMatch, storedThings, type Kind } from './import/marks.ts'
import { chunks, pages, type StoredMessage } from './import/regroup.ts'
import { createInterface } from 'node:readline'
import { Stop } from './import/stop.ts'

const USAGE = [
  "Usage: pnpm ezeli memory <address>             list the memory's photos and messages, each with a code",
  '       pnpm ezeli hide <address> [code] [--yes] hide one item by its code, or the whole memory without one',
  '       pnpm ezeli hidden                       apply every mark again, then list what is hidden, each with a code',
  '       pnpm ezeli show <code>                  stop hiding an item of that list (it returns with the next import)',
  "The address is the memory's address in the app (https://.../m/<key>, /m/<key> or just <key>).",
  'A code is the short name printed beside the item; it never changes, so it cannot name the wrong thing.',
].join('\n')

type Item = { n: number; key: string; kind: string | null; by: string; slug: string; at: string; text: string; clip: boolean; clipSource: string | null; clipDigest: string | null }
type Found = { memory: { id: string; key: string; at: string }; chat: { id: string; key: string; name: string; timezone: string }; items: Item[] }

// The memory's lasting key out of what an owner copied from the app.
export function keyOf(address: string): string {
  const last = address.trim().split(/[?#]/)[0]!.replace(/\/+$/, '').split('/').pop() ?? ''
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}

// One plain line for a failed command, never a stack trace.
export async function plain(work: () => Promise<number>): Promise<number> {
  try {
    return await work()
  } catch (error) {
    console.error(((error as { message?: string }).message ?? String(error)).replace(/\s+/g, ' ').trim() || 'Something went wrong. Run the same command again.')
    return 1
  }
}

export async function findMemory(db: Db, address: string): Promise<Found> {
  const key = keyOf(address)
  if (!key) throw new Stop(USAGE)
  const memory = await db.from('memories').select('id, key, at, chats(id, key, name, timezone)').eq('key', key).maybeSingle()
  if (memory.error) throw memory.error
  if (!memory.data) throw new Stop('No memory has that address.')
  type Message = Pick<StoredMessage, 'key' | 'at' | 'text' | 'media_kind' | 'clip_path' | 'clip_source' | 'clip_digest' | 'people'>
  const messages = db.from('messages').select('key, at, text, media_kind, clip_path, clip_source, clip_digest, people(id, display_name, slug)').eq('memory_id', memory.data.id).order('at').order('seq').order('key')
  const rows = await pages<Message>((from, to) => messages.range(from, to))
  const items = rows.map((m, index) => ({
    n: index + 1, key: m.key, kind: m.media_kind, by: m.people.display_name, slug: m.people.slug ?? m.people.id,
    at: m.at, text: m.text, clip: Boolean(m.clip_path), clipSource: m.clip_source, clipDigest: m.clip_digest,
  }))
  return { memory: memory.data, chat: memory.data.chats as unknown as Found['chat'], items }
}

const clock = (at: string, zone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at))
const when = (at: string, zone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(at))
const kindName = (kind: Kind) => (kind === 'photo' ? 'photo' : kind === 'text' ? 'message' : kind === 'media' ? 'media' : 'other media')

export const runList = (args: string[]) =>
  plain(async () => {
    if (args.length !== 1) throw new Stop(USAGE)
    const found = await findMemory(adminClient(), args[0]!)
    console.log(`${new Intl.DateTimeFormat('en-GB', { timeZone: found.chat.timezone, dateStyle: 'full' }).format(new Date(found.memory.at))} (${found.chat.name})`)
    for (const item of found.items) {
      const what = item.kind === 'photo' ? '[Photo]' : item.kind ? `[${item.kind}]` : item.text.replace(/\s+/g, ' ').slice(0, 80)
      console.log(`${codeOf(item.key)}  ${clock(item.at, found.chat.timezone)}  ${item.by}: ${what}`)
    }
    return 0
  })

// One line from the owner. No answer (nothing to read) is a no.
async function ask(question: string): Promise<boolean> {
  process.stdout.write(question)
  const lines = createInterface({ input: process.stdin })
  for await (const line of lines) {
    lines.close()
    return /^\s*(y|yes)\s*$/i.test(line)
  }
  return false
}

export const runHide = (args: string[]) =>
  plain(async () => {
    const yes = args.includes('--yes')
    const [address, code, ...rest] = args.filter((arg) => arg !== '--yes')
    if (!address || rest.length > 0 || (code !== undefined && !/^[0-9a-f]{4,32}$/.test(code))) throw new Stop(USAGE)
    const db = adminClient()
    const found = await findMemory(db, address)
    const chosen = code === undefined ? found.items : found.items.filter((item) => codeKey(item.key).startsWith(code))
    if (chosen.length === 0) throw new Stop(`This memory has no item with the code ${code}. List it with: pnpm ezeli memory <address>`)
    if (code !== undefined && chosen.length > 1) throw new Stop(`More than one item of this memory starts with ${code}. Give more of the code.`)
    const hashes = await db.from('photos').select('key, content_hash').in('key', chosen.map((item) => item.key))
    if (hashes.error) throw hashes.error
    const hashOf = new Map(hashes.data.map((row) => [row.key, row.content_hash ?? '']))
    const wanted = chosen.map((item) => {
      const clip = item.clip || item.clipSource || (found.chat.key.startsWith('discord:') && (item.kind === 'video' || item.kind === 'voice'))
      const kind = clip ? 'other' : kindOf(item.kind ? { kind: item.kind } : null)
      const match = clip
        ? [`clip:${item.key}`, item.clipSource, item.clipDigest].filter(Boolean).join(':')
        : kind === 'text' ? item.text : kind === 'photo' ? photoMatch(item.key, hashOf.get(item.key)) : ''
      return { key: item.key, chat_key: found.chat.key, person_slug: item.slug, minute: new Date(Math.floor(Date.parse(item.at) / 60_000) * 60_000).toISOString(), kind, match }
    })
    const have = new Set((await loadMarks(db, found.chat.key)).map((mark) => JSON.stringify([mark.person_slug, Date.parse(mark.minute), mark.kind, mark.match])))
    const fresh = new Map<string, (typeof wanted)[number]>()
    for (const mark of wanted) {
      const id = JSON.stringify([mark.person_slug, Date.parse(mark.minute), mark.kind, mark.match])
      if (!have.has(id)) fresh.set(id, mark)
    }

    // The match is exact where it can be. Where it cannot (no stored hash, other media), all of that
    // person's things of that kind in that minute go: say what else goes, and wait for a yes.
    const { things } = await storedThings(db, found.chat.id)
    const { hits: going, results } = matched(things, [...fresh.values()], true)
    const asked = new Set(chosen.map((item) => item.key))
    const more = [...going].filter((thing) => !asked.has(thing.message.key))
    if (more.length > 0) {
      const exact = results.every((result) => result.exact)
      console.log(exact ? `The same match also takes ${more.length === 1 ? 'this' : 'these'}:` : `The match is not exact, so ${more.length === 1 ? 'this goes' : 'these go'} with it:`)
      for (const thing of more) console.log(`  ${when(thing.message.at, found.chat.timezone)}  ${thing.message.people.display_name}: ${kindName(thing.kind)}`)
      if (!yes && !(await ask('Hide them as well? (yes/no) '))) {
        console.log('Nothing was hidden.')
        return 1
      }
    }

    for (const part of chunks([...fresh.values()].map(({ key: _key, ...mark }) => mark))) {
      const written = await db.from('hidden').insert(part)
      if (written.error) throw written.error
    }
    let done
    try {
      done = await applyMarks(db, found.chat.key)
    } catch (error) {
      if (error instanceof Stop) throw error
      throw new Stop(`${((error as { message?: string }).message ?? String(error)).replace(/\s+/g, ' ')}. The marks are saved. Run: pnpm ezeli hidden (it applies them again).`)
    }
    console.log(`Hidden: ${done.messages} ${done.messages === 1 ? 'message' : 'messages'} (${done.photos} ${done.photos === 1 ? 'photo' : 'photos'} with their files); ${done.memories} ${done.memories === 1 ? 'memory' : 'memories'} and ${done.comments} ${done.comments === 1 ? 'comment' : 'comments'} removed with them.`)
    const now = await db.from('memories').select('key').eq('id', found.memory.id).maybeSingle()
    if (now.data && now.data.key !== found.memory.key) console.log(`The memory's address is now /m/${now.data.key}.`)
    return 0
  })

export const runHidden = (args: string[]) =>
  plain(async () => {
    if (args.length !== 0) throw new Stop(USAGE)
    const db = adminClient()
    // Every mark is applied again first, so a hide that stopped halfway is finished.
    const keys = await db.from('hidden').select('chat_key')
    if (keys.error) throw keys.error
    for (const key of new Set(keys.data.map((row) => row.chat_key))) await applyMarks(db, key)
    const marks = await listMarks(db)
    if (marks.length === 0) console.log('Nothing is hidden.')
    let chat = ''
    for (const mark of marks) {
      if (mark.chatName !== chat) console.log(`${(chat = mark.chatName)}`)
      console.log(`  ${codeOf(mark.id)}  ${when(mark.minute, mark.timezone)}  ${mark.by}: ${kindName(mark.kind)}`)
    }
    return 0
  })

async function listMarks(db: Db) {
  const marks = await db.from('hidden').select('id, chat_key, person_slug, minute, kind').order('chat_key').order('hidden_at').order('id')
  if (marks.error) throw marks.error
  const chats = await db.from('chats').select('key, name, timezone')
  if (chats.error) throw chats.error
  const people = await db.from('people').select('id, slug, display_name')
  if (people.error) throw people.error
  return marks.data.map((mark) => {
    const chat = chats.data.find((candidate) => candidate.key === mark.chat_key)
    const person = people.data.find((p) => p.slug === mark.person_slug || p.id === mark.person_slug)
    return { id: mark.id, minute: mark.minute, kind: mark.kind as Kind, chatName: chat?.name ?? mark.chat_key, timezone: chat?.timezone ?? 'UTC', by: person?.display_name ?? mark.person_slug, standalone: mark.chat_key.startsWith('manual:') }
  })
}

export const runShow = (args: string[]) =>
  plain(async () => {
    const [code, ...rest] = args
    if (!code || rest.length > 0 || !/^[0-9a-f]{4,32}$/.test(code)) throw new Stop(USAGE)
    const db = adminClient()
    const found = (await listMarks(db)).filter((mark) => codeKey(mark.id).startsWith(code))
    if (found.length === 0) throw new Stop(`Nothing hidden has the code ${code}. List it with: pnpm ezeli hidden`)
    if (found.length > 1) throw new Stop(`More than one mark starts with ${code}. Give more of the code.`)
    const mark = found[0]!
    const removed = await db.from('hidden').delete().eq('id', mark.id)
    if (removed.error) throw removed.error
    const restore = mark.standalone ? 'The standalone upload must be added again.' : 'It returns with the next import of that chat.'
    console.log(`No longer hidden: ${kindName(mark.kind)} by ${mark.by}, ${when(mark.minute, mark.timezone)} (${mark.chatName}). ${restore}`)
    return 0
  })
