// The memories of the walk's own chat are hidden again (the real owner command), so the tests after it count what they did before.
import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import { localStack } from '../stack.ts'
import { ownerCommand } from './support.ts'

// The name is the one of whole-interface.setup.ts (a test file cannot be imported by another).
const CHAT = 'Gün Dönümü'
const stack = localStack()
const owner = createClient(stack.apiUrl, stack.secretKey, { auth: { persistSession: false } })

test('the chat of the walk is hidden again', async () => {
  const rows = (await owner.from('memories').select('key, chats!inner(name)').eq('chats.name', CHAT)).data ?? []
  for (const row of rows) {
    const hidden = ownerCommand(['hide', row.key as string, '--yes'])
    expect(hidden.status, hidden.stderr + hidden.stdout).toBe(0)
  }
  expect((await owner.from('memories').select('key, chats!inner(name)').eq('chats.name', CHAT)).data).toEqual([])
})
