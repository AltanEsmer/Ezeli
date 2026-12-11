# Owner Discord sync

Proposed extension to the owner import flow ([#21](https://github.com/AltanEsmer/Ezeli/issues/21), [#14](https://github.com/AltanEsmer/Ezeli/issues/14)): in the website's menu, an owner can run the existing Discord import without downloading an export by hand. This is a manual sync of **one allowlisted server text channel**, not a background Discord mirror, group DM reader or a personal-account integration. Friends have no control and cannot call the sync RPC.

## Set up in staging first

1. Tell the people whose messages are in scope about copying the channel into the private archive. Agree on who is included and reuse the private people file (mark others `leftOut`), including each Discord account ID. Start with a synthetic channel and a separate staging archive.
2. Follow the [Discord bot setup](import.md#making-the-export-the-owners-steps), steps 1–9, using only Discord's bot account, **Message Content Intent**, and access to the selected channel plus **View Channel** and **Read Message History**. Restrict its channel overrides to the approved channel. Do not copy a personal token. No Write, Administrator, Send Messages or webhook permissions are needed.
3. Apply the Discord sync database migration before enabling the UI. On a private, persistent worker that has the checkout, Node 24, dependencies and FFmpeg, set the following via its secret manager or an ignored env file with restricted permissions. Never put secrets in Vercel's `VITE_*` environment, chat, logs, or git.

| Worker variable | Value |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Target archive's server credentials |
| `DISCORD_BOT_TOKEN` | The bot token, never exposed in the browser |
| `EZELI_DISCORD_CHANNEL` | One approved server channel ID |
| `EZELI_DISCORD_PEOPLE_FILE` | Local path to the existing private people file |
| `EZELI_DISCORD_CHAT_NAME`, `EZELI_DISCORD_TIMEZONE` | **Exact existing import identity and zone** for this channel; choose once for a new channel |
| `EZELI_DISCORD_ARCHIVE_APPROVED` | `1` after the owners approve the import and have informed the group |

4. Run **one** `pnpm ezeli discord-worker` for the target archive using a supervisor on the worker host, not a short-lived Vercel request. Do not run a manual import of that same chat concurrently. To preserve custom grouping on an existing import, set the same values through `EZELI_DISCORD_PHOTO_GAP`, `EZELI_DISCORD_BEFORE`, `EZELI_DISCORD_AFTER` and `EZELI_DISCORD_MAX_MESSAGES`. If unset, the CLI defaults apply.
5. Set `VITE_DISCORD_SYNC=1` for the website build and redeploy. An owner sees **Menu → Sync Discord**; an ordinary friend does not. After a successful run, reload to see the new memories. Leave the build flag unset if the importer is not configured.

Each click queues one full channel snapshot. It pages through history, downloads supported media from Discord's CDN, and hands the snapshot to the existing importer for matching, grouping, hiding and deduplication. Re-running a sync with the same chat name and time zone keeps stable IDs. Temporary files are removed after the attempt. Do not run the worker on an untrusted machine. The runner stops rather than saving a truncated download, exceeding 100,000 messages / 4 GiB total supported media / 100 MiB per file, or seeing an unknown sender. Threads, forwarded messages, DMs and bot/webhook messages are out of scope. An all-empty channel is not applied. The importer can partially save if the storage/database fails mid-import; the same sync can be retried.

If the worker disappears while a job is queued/running, the website reports interruption. Confirm the old worker **and any child importer** are stopped, wait at least a minute after the last heartbeat, then run `pnpm ezeli discord-worker --recover` and start a fresh sync. To disable, stop the worker, remove the bot's channel access and revoke its token; remove the UI flag on the next deployment.

Before enabling for friends' real material: verify owner/friend visibility, do two syncs on an invented channel and confirm the second adds no duplicates, add one new photo and see it in the timeline, and check that hidden items stay hidden. Check the browser control and worker on the hosted staging setup before enabling production.
