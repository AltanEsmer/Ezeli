import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { adminClient, type Db } from './supabase.ts'
import { readPeople } from './import/people.ts'
import { isTimeZone } from './import/time.ts'
import { DiscordSyncError, writeDiscordSnapshot } from './discord-snapshot.ts'

const names = ['DISCORD_BOT_TOKEN', 'EZELI_DISCORD_CHANNEL', 'EZELI_DISCORD_PEOPLE_FILE', 'EZELI_DISCORD_CHAT_NAME', 'EZELI_DISCORD_TIMEZONE'] as const
const cli = fileURLToPath(new URL('./ezeli.ts', import.meta.url))

export async function runDiscordWorker(args: string[]): Promise<number> {
  const recover = args.length === 1 && args[0] === '--recover'
  if (args.length && !recover) throw new Error('Usage: pnpm ezeli discord-worker [--recover]')
  if (process.env.EZELI_DISCORD_ARCHIVE_APPROVED !== '1') throw new Error('Confirm group notice and owner approval; see docs/discord-sync.md.')
  const db = adminClient([...names])
  const [token, channel, people, chat, timezone] = names.map((name) => process.env[name]!) as [string, string, string, string, string]
  if (!/^\d{17,20}$/.test(channel) || !chat.trim() || !isTimeZone(timezone)) throw new Error('Check the private Discord worker configuration.')
  readPeople(people)
  const grouping = ['photo-gap', 'before', 'after', 'max-messages'].flatMap((option) => {
    const value = process.env[`EZELI_DISCORD_${option.toUpperCase().replaceAll('-', '_')}`]
    if (value === undefined) return []
    if (!/^\d{1,6}$/.test(value)) throw new Error('Invalid Discord grouping configuration.')
    return [`--${option}`, value]
  })
  if (recover) {
    // Recovery is a deliberate operation after the former worker is confirmed stopped.
    const result = await db.from('discord_sync_state').update({ status: 'failed', changed_at: new Date().toISOString() })
      .eq('singleton', true).in('status', ['running', 'queued'])
      .lt('runner_seen_at', new Date(Date.now() - 60_000).toISOString())
    if (result.error) throw new Error('Could not recover sync state.')
  }
  let stopping = false
  const stop = () => { stopping = true }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  console.info('Discord sync worker ready.')
  try {
    while (!stopping) {
      if (!await heartbeat(db)) throw new Error('Could not reach sync state. Check Supabase and apply the sync migration.')
      const claim = await db.from('discord_sync_state').update({ status: 'running', changed_at: new Date().toISOString() })
        .eq('singleton', true).eq('status', 'queued').select('changed_at').maybeSingle()
      if (claim.error) throw new Error('Could not claim the Discord sync.')
      if (claim.data) await perform(db, claim.data.changed_at as string, { token, channel, people, chat, timezone }, grouping)
      else await sleep(5000)
    }
  } finally {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
  return 0
}

async function heartbeat(db: Db) {
  const result = await db.from('discord_sync_state').update({ runner_seen_at: new Date().toISOString() }).eq('singleton', true)
  return !result.error
}

async function perform(db: Db, claimedAt: string, config: Record<'token' | 'channel' | 'people' | 'chat' | 'timezone', string>, grouping: string[]) {
  const folder = await mkdtemp(join(tmpdir(), 'ezeli-discord-sync-'))
  const timer = setInterval(() => { void heartbeat(db).catch(() => {}) }, 10_000)
  let status = 'failed'
  try {
    const who = readPeople(config.people)
    await writeDiscordSnapshot(folder, config.channel, config.token, (id) => {
      const match = who.find('discord', id)
      return !match ? 'unknown' : match.leftOut ? 'exclude' : 'include'
    })
    // Don't pass the Discord token to the importer or publish CLI output (which may contain names).
    const { DISCORD_BOT_TOKEN: _secret, ...env } = process.env
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [cli, 'import', folder, '--people', config.people, '--timezone', config.timezone, '--chat', config.chat, ...grouping], {
        env, stdio: 'ignore',
      })
      child.once('error', reject)
      child.once('close', (code) => code === 0 ? resolve() : reject(new DiscordSyncError('Import failed. Review the private configuration and retry.')))
    })
    status = 'done'
  } catch (error) {
    console.error(error instanceof DiscordSyncError ? error.message : 'Discord sync failed. Check private configuration and network access.')
  } finally {
    clearInterval(timer)
    await rm(folder, { recursive: true, force: true })
    const update = await db.from('discord_sync_state').update({ status, changed_at: new Date().toISOString() })
      .eq('singleton', true).eq('status', 'running').eq('changed_at', claimedAt)
    if (update.error) throw new Error('Sync result could not be recorded.')
  }
}
