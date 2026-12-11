import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'
import { writeDiscordSnapshot } from '../../cli/discord-snapshot.ts'

const channel = '200000000000000099'
const one = '900000000000000001'
const two = '900000000000000002'
const person = '200000000000000001'
const other = '200000000000000002'
const excluded = '200000000000000004'
const attachment = '900000000000000003'
const photo = await readFile('tests/fixtures/discord/weekend/media/kayik-91c2d7e04b6a35f8.png')
const mediaUrl = `https://cdn.discordapp.com/attachments/${channel}/${attachment}/photo.png?ex=example`
const media = { id: attachment, filename: 'photo.png', size: photo.length, url: mediaUrl }
const row = (id: string, user: string, content: string, attachments: typeof media[] = []) => ({
  id, channel_id: channel, type: 0, timestamp: '2023-07-14T17:58:11Z', content,
  author: { id: user, username: 'invented' }, mentions: [{ id: other, username: 'invented-too' }], attachments,
})
const sender = (id: string) => id === excluded ? 'exclude' as const : id === person || id === other ? 'include' as const : 'unknown' as const

function fake(rows: ReturnType<typeof row>[][], download = Response.json(null, { status: 404 })) {
  const calls: string[] = []
  const fetcher: typeof fetch = async (input, config) => {
    const url = new URL(String(input))
    calls.push(url.href)
    const headers = new Headers(config?.headers)
    expect(config?.redirect).toBe('error')
    if (url.hostname === 'cdn.discordapp.com') {
      expect(headers.has('Authorization')).toBe(false)
      return download
    }
    expect(headers.get('Authorization')).toBe('Bot invented-token')
    if (!url.pathname.endsWith('/messages')) return Response.json({ id: channel, guild_id: 'invented', type: 0 })
    return Response.json(rows.shift() ?? [])
  }
  return { calls, fetcher }
}

test('Discord pages become an existing CLI trial, with media, mentions and omitted senders', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ezeli-discord-test-'))
  try {
    const extra = '900000000000000000'
    const { fetcher, calls } = fake([
      [row(two, person, `Piknik <@${other}>`, [media])],
      [row(one, other, 'Termos'), row(extra, excluded, 'GUIDE-EXCLUDED')],
    ], new Response(new Uint8Array(photo)))
    await writeDiscordSnapshot(dir, channel, 'invented-token', sender, fetcher)
    expect(calls.some((url) => url.endsWith(`before=${two}`))).toBe(true)
    const trial = spawnSync(process.execPath, [
      'cli/ezeli.ts', 'import', dir, '--people', 'tests/fixtures/discord/people.json', '--timezone', 'UTC', '--trial', '--details',
    ], { encoding: 'utf8' })
    expect(trial.stderr).toBe('')
    expect(trial.status).toBe(0)
    expect(trial.stdout).toContain('Photos:      1')
    expect(trial.stdout).toContain('Piknik @Limon')
    expect(trial.stdout).not.toContain('GUIDE-EXCLUDED')
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('a failed media download or unknown sender prevents a snapshot from reaching the importer', async () => {
  for (const [user, message] of [[person, 'could not be downloaded'], ['999999999999999999', 'private people file']]) {
    const dir = await mkdtemp(join(tmpdir(), 'ezeli-discord-test-'))
    try {
      const { fetcher } = fake([[row(two, user!, 'Piknik', [media])]])
      await expect(writeDiscordSnapshot(dir, channel, 'invented-token', sender, fetcher)).rejects.toThrow(message)
      await expect(readFile(join(dir, 'messages.json'))).rejects.toThrow()
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
})
