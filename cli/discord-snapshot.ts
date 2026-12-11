// Adapt Discord's official bot API to the existing Discord import format.
import { createWriteStream } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setTimeout as sleep } from 'node:timers/promises'

const snowflake = /^\d{17,20}$/
const media = /\.(?:jpe?g|png|webp|gif|hei[cf]|mp4|mov|webm|m4v|mkv|avi|3gp|ogg|opus)$/i
const maxMedia = 100 * 1024 * 1024
const maxSnapshotMedia = 4 * 1024 * 1024 * 1024
const maxMessages = 100_000

type Account = { id: string; username: string; bot?: boolean; member?: { nick?: string } }
type Attachment = { id: string; filename: string; size: number; url: string }
type Message = {
  id: string; type: number; timestamp: string; content: string; channel_id: string
  author: Account; member?: { nick?: string }; mentions: Account[]; attachments: Attachment[]
  webhook_id?: string; message_snapshots?: unknown[]
}
const account = (user: Account) => ({
  id: user.id, name: user.username, nickname: user.member?.nick, isBot: user.bot === true,
})
export class DiscordSyncError extends Error {}

async function request(fetcher: typeof fetch, url: string, token?: string) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetcher(url, {
      headers: token ? { Authorization: `Bot ${token}` } : undefined,
      redirect: 'error', signal: AbortSignal.timeout(90_000),
    })
    if (response.status !== 429 || attempt === 4) return response
    const retry = Number(response.headers.get('retry-after') ?? 1)
    await response.body?.cancel()
    if (!Number.isFinite(retry) || retry > 60) throw new DiscordSyncError('Discord rate limit; retry later.')
    await sleep(Math.max(retry, 0.1) * 1000)
  }
}

export async function writeDiscordSnapshot(
  folder: string, channel: string, token: string,
  sender: (id: string) => 'include' | 'exclude' | 'unknown',
  fetcher: typeof fetch = fetch,
) {
  if (!snowflake.test(channel)) throw new DiscordSyncError('Invalid Discord channel configuration.')
  const base = `https://discord.com/api/v10/channels/${channel}`
  const info = await request(fetcher, base, token)
  if (!info.ok) throw new DiscordSyncError('Discord channel access failed.')
  const metadata = await info.json() as { id?: string; guild_id?: string; type?: number }
  if (metadata.id !== channel || !metadata.guild_id || ![0, 5].includes(metadata.type ?? -1)) {
    throw new DiscordSyncError('Configure one Discord server text channel.')
  }

  const messages: Message[] = []
  let before: string | undefined
  for (;;) {
    const response = await request(fetcher, `${base}/messages?limit=100${before ? `&before=${before}` : ''}`, token)
    if (!response.ok) throw new DiscordSyncError('Discord message history could not be read.')
    const page = await response.json() as Message[]
    if (!Array.isArray(page) || page.length > 100 || messages.length + page.length > maxMessages) {
      throw new DiscordSyncError('Discord snapshot exceeded its safe limit or was invalid.')
    }
    if (!page.length) break
    for (const message of page) {
      if (!snowflake.test(message.id) || message.channel_id !== channel || (before && BigInt(message.id) >= BigInt(before))) {
        throw new DiscordSyncError('Discord returned an unexpected message page.')
      }
    }
    messages.push(...page)
    before = page.reduce((min, row) => BigInt(row.id) < BigInt(min) ? row.id : min, page[0]!.id)
  }
  const ordinary = [...new Map(messages.map((row) => [row.id, row])).values()]
    .filter((row) => [0, 19].includes(row.type) && !row.author.bot && !row.webhook_id && !row.message_snapshots?.length)
    .sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1)
  if (!ordinary.some((row) => row.content || row.attachments.length)) {
    throw new DiscordSyncError('No readable Discord content; check Message Content Intent and Read Message History.')
  }
  if (ordinary.some((row) => sender(row.author.id) === 'unknown')) {
    throw new DiscordSyncError('Update the private people file before syncing.')
  }

  await mkdir(join(folder, 'media'))
  const exported = []
  let total = 0
  for (const row of ordinary) {
    const included = sender(row.author.id) === 'include'
    const attachments = []
    for (const item of row.attachments) {
      if (!snowflake.test(item.id) || !item.filename) throw new DiscordSyncError('Invalid Discord attachment.')
      let path = ''
      if (included && media.test(item.filename)) {
        const url = new URL(item.url)
        if (url.protocol !== 'https:' || !['cdn.discordapp.com', 'media.discordapp.net'].includes(url.host) ||
            url.username || url.password || !url.pathname.startsWith(`/attachments/${channel}/${item.id}/`) ||
            !Number.isSafeInteger(item.size) || item.size < 0 || item.size > maxMedia || total + item.size > maxSnapshotMedia) {
          throw new DiscordSyncError('Discord media exceeded its safe limit or had an unexpected address.')
        }
        total += item.size
        const response = await request(fetcher, url.href)
        const body = response.body
        if (!response.ok || !body) throw new DiscordSyncError('A Discord attachment could not be downloaded; nothing was imported.')
        // Use an id-derived path; the display filename never selects a disk path.
        path = `media/${item.id}${item.filename.match(media)![0]!.toLowerCase()}`
        let bytes = 0
        await pipeline(body, new Transform({
          transform(chunk: Buffer, _encoding, done) {
            bytes += chunk.length
            done(bytes > item.size ? new DiscordSyncError('Discord attachment size changed.') : null, chunk)
          },
        }), createWriteStream(join(folder, path), { flags: 'wx', mode: 0o600 }))
        if (bytes !== item.size) throw new DiscordSyncError('Discord returned an incomplete attachment.')
      }
      attachments.push({ id: item.id, fileName: item.filename, url: path })
    }
    const mentions = row.mentions.map(account)
    const content = row.content
    exported.push({
      id: row.id, type: row.type === 0 ? 'Default' : 'Reply', timestamp: row.timestamp, content,
      author: account({ ...row.author, member: row.member }), mentions, attachments,
    })
  }
  await writeFile(join(folder, 'messages.json'), JSON.stringify({ messages: exported }), { mode: 0o600 })
}
