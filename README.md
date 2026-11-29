# Ezeli

Ezeli is a private archive for a friend group's WhatsApp and Discord history. Owners import chat exports, and friends sign in with personal links. A memory brings together photos shared around the same time and the messages that give them context. It can also include videos and voice notes.

Friends can browse the photo timeline, search for exact lines, explore memories by person, leave comments, and see photos with known capture locations on a globe.

## Run locally

Use Node.js 24 or later, pnpm 11.18.0, and a running Docker engine. From the repository root, run:

```sh
pnpm install --frozen-lockfile
sh scripts/supabase-env.sh
pnpm exec supabase start
eval "$(sh scripts/local-env.sh)"
pnpm ezeli person add --name "Demo Owner" --owner
pnpm dev --host 127.0.0.1 --port "${EZELI_APP_URL##*:}"
```

Open the personal link printed by the CLI once Vite is running. Treat personal links like passwords. `local-env.sh` writes the browser configuration to `.env.local`. Running it with `eval` sets the owner CLI credentials in the current shell. To stop this worktree's database, run `pnpm exec supabase stop`.

## Import and manage memories

Use the owner CLI to load WhatsApp and Discord chat exports. Start with a trial to preview the import without writing to the database.

```sh
pnpm ezeli import path/to/export --people path/to/people.json --timezone Europe/Copenhagen --trial
```

See the [import guide](docs/import.md) for export layouts, the people file, and how to save or repeat an import. The [personal links guide](docs/sign-in.md) covers accounts and replacement links. The [hiding guide](docs/hiding.md) explains how to hide and restore memories and individual items.

Keep real exports, people files, and secret keys in the ignored `private/` directory or outside the checkout. Use invented names and messages in fixtures and public contributions.

## Curate Who said it?

Run `pnpm ezeli memory <memory-address>` with the owner CLI credentials to find the code beside the line. Save the question with `pnpm ezeli quote <memory-address> <code> "<first name>" "<second name>" "<third name>"`. For a three-question game, give three groups of arguments in play order. Each group takes three distinct display names, including the author. Share the address the command prints with friends who have personal links. Running the command again replaces the current question.

## Verify changes

Start the local Supabase stack and install FFmpeg for the import tests.

```sh
pnpm typecheck
pnpm check:size
pnpm test
pnpm build
```

For the browser suite, install Chromium (`pnpm exec playwright install chromium`). Run `pnpm test:browser` with a dedicated local Supabase stack and the Vite dev server stopped. **The browser suite clears data from its local stack, including chats, people, and media.**

The [project spec](https://github.com/AltanEsmer/Ezeli/issues/1) defines the scope. See the [glossary](GLOSSARY.md) for project terms.
