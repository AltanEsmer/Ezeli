// The one browser test setup: a phone-size browser, the app served by Vite,
// and the local Supabase that is already running (pnpm exec supabase start).
import { defineConfig, devices } from '@playwright/test'
import { localStack } from './tests/stack.ts'

const stack = localStack()

export default defineConfig({
  testDir: 'tests/browser',
  globalSetup: './tests/browser/wipe.ts',
  // In order: the tests that need an empty timeline, then the real import on the made-up
  // exports, then the tests that look at what it saved.
  projects: [
    { name: 'sign-in', testMatch: ['sign-in.spec.ts', 'replace-link.spec.ts'] },
    { name: 'import', testMatch: 'import.setup.ts', dependencies: ['sign-in'] },
    { name: 'memories', testMatch: ['timeline.spec.ts', 'stage.spec.ts', 'strip.spec.ts', 'language.spec.ts', 'shell.spec.ts', 'discord-sync.spec.ts'], dependencies: ['import'] },
    // Imports more chats of its own, so it runs after the timeline tests have counted.
    { name: 'memory-import', testMatch: 'memory.setup.ts', dependencies: ['memories'] },
    { name: 'memory', testMatch: ['memory.spec.ts', 'comments.spec.ts'], dependencies: ['memory-import'] },
    // Two more chats, imported once: the tests below count them, so they run after the tests above have counted.
    { name: 'full-timeline', testMatch: 'full-timeline.setup.ts', dependencies: ['memory'] },
    // The people pages: they read what the earlier projects imported and what people.setup.ts adds.
    { name: 'people-import', testMatch: 'people.setup.ts', dependencies: ['full-timeline'] },
    { name: 'people', testMatch: 'people.spec.ts', dependencies: ['people-import'] },
    // Seed the shared fixtures of the jump box before its parallel workers start.
    { name: 'jump-import', testMatch: 'jump.setup.ts', dependencies: ['people'] },
    { name: 'jump', testMatch: 'jump.spec.ts', dependencies: ['jump-import'] },
    // Last: a few thousand made-up memories, made at test time. They are removed once every test
    // that uses them has finished (the teardown), so one failure cannot take the data from the next.
    { name: 'large-import', testMatch: 'large.setup.ts', dependencies: ['jump'], teardown: 'large-clean' },
    { name: 'large', testMatch: 'large.spec.ts', dependencies: ['large-import'], fullyParallel: false },
    { name: 'large-clean', testMatch: 'large.teardown.ts' },
    // Hides things of a chat of its own, last: it adds a chat, and the tests above count memories.
    { name: 'hiding', testMatch: 'hiding.spec.ts', dependencies: ['large'] },
    // A made-up album of June 2016 (the tests below find it): it adds a chat, so it runs last.
    { name: 'memory-list-import', testMatch: 'memory-list.setup.ts', dependencies: ['hiding'] },
    // A long chat for the memory screen: it adds a memory, so it runs after everything that counts.
    { name: 'memory-screen-import', testMatch: 'memory-screen.setup.ts', dependencies: ['memory-list-import'] },
    { name: 'memory-screen', testMatch: 'memory-screen.spec.ts', dependencies: ['memory-screen-import'] },
    // Last: every screen, the private page and the menu at four widths, and less motion.
    // The walk has a chat of its own (three Julys), made here and hidden again by the teardown.
    { name: 'whole-interface-import', testMatch: 'whole-interface.setup.ts', dependencies: ['memory-screen'], teardown: 'whole-interface-clean' },
    { name: 'whole-interface-clean', testMatch: 'whole-interface.teardown.ts' },
    { name: 'whole-interface', testMatch: 'whole-interface.spec.ts', dependencies: ['whole-interface-import'] },
    { name: 'old-addresses', testMatch: 'old-addresses.spec.ts', dependencies: ['whole-interface'] },
    // Reads the tokens from the page and the contrast of every pair of text and surface; it needs no data.
    { name: 'contrast', testMatch: 'contrast.spec.ts', dependencies: ['old-addresses'] },
    { name: 'add-memory', testMatch: 'add-memory.spec.ts', dependencies: ['contrast'] },
    { name: 'globe', testMatch: 'globe.spec.ts', dependencies: ['add-memory'] },
    { name: 'globe-backfill', testMatch: 'globe-backfill.spec.ts', dependencies: ['globe'] },
    { name: 'clips', testMatch: 'clips.spec.ts', dependencies: ['globe-backfill'] },
    { name: 'clip-hiding', testMatch: 'clip-hiding.spec.ts', dependencies: ['clips'] },
    { name: 'quote-game', testMatch: 'quote-game.spec.ts', dependencies: ['clip-hiding'] },
    { name: 'three-quotes', testMatch: 'three-quotes.spec.ts', dependencies: ['quote-game'] },
    { name: 'quote-visibility', testMatch: 'quote-visibility.spec.ts', dependencies: ['three-quotes'] },
    // The game and the small pages in the Graphite look: a round of its own (a chat of January 2000), like the two above.
    { name: 'pages-128', testMatch: 'pages-128.spec.ts', dependencies: ['quote-visibility'] },
    { name: 'month-timeline', testMatch: 'month-timeline.spec.ts', dependencies: ['pages-128'] },
    { name: 'related-memories', testMatch: 'related-memories.spec.ts', dependencies: ['month-timeline'], fullyParallel: false },
    { name: 'memory-years', testMatch: 'memory-years.spec.ts', dependencies: ['related-memories'] },
    // Ask Ezeli: its two chats are imported once, then the spec reads them.
    { name: 'archive-ai-import', testMatch: 'archive-ai.setup.ts', dependencies: ['memory-years'] },
    { name: 'archive-ai', testMatch: 'archive-ai.spec.ts', dependencies: ['archive-ai-import'] },
    // It empties the database and imports a made-up archive of its own for looking closer, so only
    // the project that does the same may run after it. One worker, as its tests hide and count memories.
    { name: 'closer-import', testMatch: 'closer.setup.ts', dependencies: ['archive-ai'] },
    { name: 'closer', testMatch: 'closer.spec.ts', dependencies: ['closer-import'], fullyParallel: false },
    // Last: Keep needs a stretch of more than 80 memories to see its marks, and the memories it keeps
    // must not change the counts of any test before it, so it empties the database again and imports
    // an archive of its own. Nothing may run after it. One worker: its tests share the kept memories
    // of a few people.
    { name: 'keep-import', testMatch: 'keep.setup.ts', dependencies: ['closer'] },
    { name: 'keep', testMatch: 'keep.spec.ts', dependencies: ['keep-import'], fullyParallel: false },
  ],
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 844 },
    baseURL: stack.appUrl,
  },
  webServer: {
    command: `pnpm exec vite --host 127.0.0.1 --port ${stack.appPort} --strictPort`,
    url: stack.appUrl,
    reuseExistingServer: false,
    env: {
      VITE_DISCORD_SYNC: '1',
      VITE_SUPABASE_URL: stack.apiUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: stack.publishableKey,
    },
  },
})
