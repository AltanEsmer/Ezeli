import { findMemory, plain } from './hide.ts'
import { codeKey } from './import/marks.ts'
import { Stop } from './import/stop.ts'
import { adminClient, type Db } from './supabase.ts'

async function question(db: Db, [address, code, ...names]: string[]) {
  if (!address || !code || !/^[0-9a-f]{4,32}$/.test(code)) {
    throw new Stop('Give a Memory address and a line code from: pnpm ezeli memory <address>')
  }
  const { items } = await findMemory(db, address)
  const matches = items.filter((item) => codeKey(item.key).startsWith(code))
  if (matches.length !== 1) throw new Stop('Choose one line by its code from: pnpm ezeli memory <address>')
  return { key: matches[0]!.key, names }
}

export const runQuote = (args: string[]) => plain(async () => {
  if (args.length !== 5 && args.length !== 15) {
    throw new Stop('Usage: pnpm ezeli quote <memory address> <code> <name> <name> <name> (one or three groups)')
  }
  const db = adminClient(['EZELI_APP_URL'])
  const link = new URL('/who-said-it', process.env.EZELI_APP_URL)
  const questions = []
  for (let i = 0; i < args.length; i += 5) questions.push(await question(db, args.slice(i, i + 5)))
  const saved = await db.rpc('configure_quotes', { p_questions: questions })
  if (saved.error) throw saved.error
  console.log(link.href)
  return 0
})
