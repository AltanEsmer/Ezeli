# Ezeli

Ezeli is a private archive for a friend group's WhatsApp and Discord history. Owners import chat exports, and friends sign in with personal links. A memory brings together photos shared around the same time and the messages that give them context. It can also include videos and voice notes.

Friends can browse the photo timeline, jump to a line, a person, a year or a month from one box, explore memories by person, leave comments, and see photos with known capture locations on a small globe beside each memory's date and on the full globe (Places) it opens.

Open **Ask Ezeli** (bottom left of the timeline strip). **Ask the archive** answers a question and links to the memories it used; **What if?** (also a button on the stage) writes a fictional story about the photo on show. When the shared AI quota is reached, a line shows the wait time and the archive stays browsable. The [AI roadmap and synthetic fixtures](docs/ai/airoadmap.md) describe the checks behind these features.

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

For optional owner-only sync from the website menu, see [Discord sync setup](docs/discord-sync.md).

See the [import guide](docs/import.md) for export layouts, the people file, and how to save or repeat an import. The [personal links guide](docs/sign-in.md) covers accounts and replacement links. The [hiding guide](docs/hiding.md) explains how to hide and restore memories and individual items.

Keep real exports, people files, and secret keys in the ignored `private/` directory or outside the checkout. Use invented names and messages in fixtures and public contributions.

## Curate Who said it?

Run `pnpm ezeli memory <memory-address>` with the owner CLI credentials to find the code beside each line. Save the game with `pnpm ezeli quote` followed by three groups of `<memory-address> <code> "<first name>" "<second name>" "<third name>"` in play order. Use three distinct display names per question, including its author. Share the address the command prints with friends who have personal links. Saving a new round replaces all three questions and keeps the same address.

## Run What if from the terminal

Put `GROQ_API_KEY` in the ignored `private/what-if.env` file. With the local Supabase stack running, serve the function:

```sh
pnpm exec supabase functions serve what-if --env-file private/what-if.env
```

Invoke it with a signed-in Ezeli user’s access token and the photo’s message UUID from the `message` field of `memory_detail.photos`. Set `EZELI_SUPABASE_URL`, `EZELI_PUBLISHABLE_KEY`, `EZELI_ACCESS_TOKEN`, and `EZELI_PHOTO_ID` in the calling shell:

```sh
curl --silent --show-error --fail-with-body \
  "${EZELI_SUPABASE_URL}/functions/v1/what-if" \
  -H "apikey: ${EZELI_PUBLISHABLE_KEY}" \
  -H "Authorization: Bearer ${EZELI_ACCESS_TOKEN}" \
  -H 'Content-Type: application/json' \
  --data "{\"photoId\":\"${EZELI_PHOTO_ID}\"}"
```

The response contains `photoId`, `title`, and `story`. To supply a premise, add a `question` string of up to 500 characters. The function downloads the photo using the caller’s Supabase access. It uses one Groq call per story. A draft that fails the function’s checks (a “Ya …?” title, three sentences, the named detail used in the story) returns `502`, and the function log names the failed check without the story, the premise or the photo. An invalid session returns `401`, and a photo with no readable row returns `404`. Groq rate limits return `429` with `Retry-After` when Groq provides it.

## Ask the archive from the terminal

Apply the local migrations with `pnpm exec supabase migration up`, then serve both functions with the same `GROQ_API_KEY` file.

```sh
pnpm exec supabase functions serve --env-file private/what-if.env
```

Send a question of up to 500 characters with the same Ezeli access token.

```sh
curl --silent --show-error --fail-with-body \
  "${EZELI_SUPABASE_URL}/functions/v1/archive-assistant" \
  -H "apikey: ${EZELI_PUBLISHABLE_KEY}" \
  -H "Authorization: Bearer ${EZELI_ACCESS_TOKEN}" \
  -H 'Content-Type: application/json' \
  --data '{"question":"Piknikte kırmızı termosa ne koyduk?"}'
```

The response contains `answer` and `sourceMemoryKeys`. Use the app’s `memoryPath(key)` to open a returned key. With no visible supporting evidence, the source array is empty. The assistant sends up to two short excerpts per memory from up to three matching memories to Groq. It checks the source IDs and rechecks the supplied excerpts before returning a generated answer.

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
