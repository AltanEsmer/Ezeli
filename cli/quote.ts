import { findMemory, plain } from './hide.ts'
import { codeKey } from './import/marks.ts'
import { Stop } from './import/stop.ts'
import { adminClient } from './supabase.ts'

export const runQuote = (args: string[]) => plain(async () => {
  const [address, code, ...names] = args
  if (!address || !code || !/^[0-9a-f]{4,32}$/.test(code) || names.length !== 3) {
    throw new Stop('Usage: pnpm ezeli quote <memory address> <code> <name> <name> <name>')
  }
  const db = adminClient(['EZELI_APP_URL'])
  const link = new URL('/who-said-it', process.env.EZELI_APP_URL)
  const { items } = await findMemory(db, address)
  const matches = items.filter((item) => codeKey(item.key).startsWith(code))
  if (matches.length !== 1) throw new Stop('Choose one line by its code from: pnpm ezeli memory <address>')
  const saved = await db.rpc('configure_quote', { p_message_key: matches[0]!.key, p_names: names })
  if (saved.error) throw saved.error
  console.log(link.href)
  return 0
})
