# Design

The Quiet Gallery look: neutral surfaces, the photos as the only colour, one terracotta accent. Dark is the first theme and light gets equal care. The theme follows the device; there is no switch. Source: spec issue 50. Each screen ticket added its screen to this file; ticket 58 checked the whole.

## Where the styles live

All in `src/styles/`. The shell and timeline styles load in order from `src/main.tsx`; the globe's styles load when the globe opens.

| File | Holds | Who edits it |
|---|---|---|
| `tokens.css` | the tokens below, the base (reset, body, focus, `.btn`, the fade) | anyone adding a token |
| `shell.css` | the header, the menu, the small pages | the shell only |
| `memoryitem.css` | a memory on a list and the place of a photo (ticket 53) | the memory on a list |
| `timeline.css` | the list's frame: month headings, list of years, ends, notes (ticket 53) | a person's page |
| `stage.css` | the stage, the steps and the full-screen photo (ticket 118) | the stage |
| `comments.css` | the comments under a memory (ticket 55) | the comments |
| `people.css` | the people page and a person's page (ticket 56) | the people screens |
| `search.css` | the search screen's header (ticket 57) | the search screen |
| `globe.css` | the map, controls and photo choices (tickets 73 and 74) | the globe |
| `quote-game.css` | the quoted line and result links (tickets 88–90) | Who said it? |

A rebuilt screen gets its own file (for example `timeline.css`), imported in `main.tsx`, named for the screen and using only tokens. Class names of a screen are its own; shared names are only those in `tokens.css` and `shell.css` (`.btn`, `.top`, `.sheet`, `.notice`, `.fade-in`).

## Colour tokens

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#0E0F11` | `#FAFAF8` | page background |
| `--surface` | `#17181B` | `#FFFFFF` | blocks, the menu |
| `--ink` | `#ECECEA` | `#16181B` | text |
| `--muted` | `#9A9EA6` | `#636870` | secondary text |
| `--line` | `#26282C` | `#E6E6E1` | 1 px lines |
| `--accent` | `#E0734F` | `#A83E1C` | accent for text |
| `--mark` | `#E0734F` | `#C8502D` | accent for rules and marks |
| `--tint` | `--mark` 12% into `--surface` | `--mark` 8% into `--bg` | the block behind a comment |
| `--stage` | `#08090A` | `#F0F0EC` | the stage behind a large photo |

Text keeps 4.5 to 1 or more against what it sits on, in both themes (the PR of ticket 58 holds the table of every pair; the lowest is muted on the tint in light at 4.84 and accent on the tint in dark at 4.87). Disabled controls are the one exception. No shadows, no tilt, no texture. Photos are the only strong colour.

## Type

Inter Tight (400, 600) for the interface, `--ui`. Newsreader (400, 400 italic) for the line of conversation on the timeline and for comments, `--serif`. Both are packaged by Fontsource (`@fontsource/inter-tight`, `@fontsource/newsreader`), the full files with their `unicode-range` so the Turkish letters come from the latin-ext part; nothing is fetched from another site. Names and chat text carry `lang="tr"`; the page carries `lang` of the labels.

| Token | Size | Use |
|---|---|---|
| `--text-sm` | 13px | small print, hints, counts |
| `--text-md` | 15px | body, bar |
| `--text-lg` | 18px | the name Ezeli, lead lines |
| `--text-xl` | 24px | names in the menu, section headings |
| `--text-xxl` | 32px | the heading of a small page, screen titles |

Weights are 400 and 600 only.

## Spacing and shape

Steps: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16 (the page gutter on a phone), `--space-5` 24, `--space-6` 40, `--space-7` 64. Photos sit in blocks with `--gap` 2px between them and `--radius` 6px corners. A target is at least 44 px high.

## The 900 px rule

Wide is a window of 900 px or more, narrow is less. In CSS it is `@media (min-width: 900px)`; there is no JavaScript for it. The wide layout is designed at 1440 px and must hold from 900 to 1920 px. No screen scrolls sideways at 390, 900, 1440 and 1920 px.

## The shell and the header (ticket 118)

One `<header class="top">` with `<nav aria-label="Pages">` and one `<main class="content">` in `src/Shell.tsx`. The header is `--bar-h` high (64px; 72px from 900 px) with a 1px `--s4` line under it. From the left: the name Ezeli (opens the newest memory), then temporary links to the old pages (People, Search, Globe, Import photos), and at the right the signed-in person's name, which opens the menu (`Menu: <name>`, a sheet under the header, 64px from the right side when wide).

- The current place has `aria-current="page"` (accent rule under the link). On the stage no link is current.
- A screen change is a new `<main>` that fades in (`.fade-in`, 160 ms, `--fade`). Stepping between memories keeps the same `<main>`. With the device set to less motion nothing animates.
- Every control shows the keyboard focus: a 2px accent outline, 2px offset.
- The stage sets `--bg: var(--graphite-bg)` through `.shell.on-stage`. The old pages keep their old tokens; the Graphite tokens (`--s1` to `--s4`, `--mut`, `--soft`, `--text`, `--graphite-bg`, `--font`, `--ease`, `--spring`) sit beside them, dark and light, following the device. Inter 400, 500 and 600 come from `@fontsource/inter`, packaged with the app. Text pairs are 4.5 to 1 or more in both themes; `--s4` is for lines and bars only.

## The menu

A dialog (`role="dialog"`, `aria-modal`) card of 360px at most, over a dimmed page: 8px under the header, centred on a phone and 64px from the right side on a PC, on the Graphite surfaces (`--s1` with a `--s4` line), opened by the header's person button (accessible name `Menu: <name>`). It holds, in order: "Signed in as", the name, the owner mark for an owner, the language switch (Türkçe and English, each in its own language, `aria-pressed`), and the sign-out button. The close button is first; Tab stays inside; Escape and the dimmed page close it and the focus goes back to the button. It fades in and out (`--fade`, 160 ms); with less motion it just appears and goes. Closing it twice is one close.

## The small pages

The private page, the bad-link page and the failed page (`.notice`, a `<main>` with no bar): the name Ezeli in muted 18px, a heading (`--text-xxl`), one short paragraph in muted text (36 characters wide at most), all centred in the window, both sizes the same. One `.btn` under it where there is something to do (the failed page: Try again). No card, no decoration. A loading screen is an empty `<main aria-busy>` on the page background.

## A memory on a list (ticket 53)

One part draws a memory wherever a list of memories is shown: `MemoryItem` (`src/MemoryItem.tsx`, styles `memoryitem.css`). A person's page and search results use it. The root is the stage since ticket 118, so there is no list of the whole archive. The list's own frame (month headings, list of years, ends, notes) is `src/Memories.tsx` with `timeline.css`. These lists keep the old tokens and typefaces until their tickets move them onto the stage.

**A memory (`article`, one link to the memory's address).** Date as a heading (15px, 600), the line of conversation (Newsreader italic, 18px narrow and 21px wide, 2 lines narrow and 4 wide, left out when the memory has no text), "Sent by" with the names, and the counts (13px, muted). The comment count is in the accent and is not there at all when there are none. Names and the line carry `lang="tr"`.

- Narrow: the block of photos, then the words, 38px between memories, about two to a screen. The block has 2px gaps and a 6px corner. One photo: as wide as the block, in its own shape from 1 to 1.6 (wide, never tall). Two: halves, 1.6 to 1. Three: one large on the left (2/3), two stacked. Four or more: two by two, 1.4 to 1; with more than four, the fourth carries "+N" (the photos not shown).
- Wide: one row, 46px apart. The words in a column of 280px, 40px gap, the photos on the right in a box 224px high, each at its own shape (0.4 to 3), 2px gaps. When all photos nearly fit, the row gives up height to show all, down to 188px. Otherwise as many as fit at 224px, then one more cut to what is left of the row (when at least 96px; when less is left the last photo grows to fill it), so a row is always full, and the last carries "+N". A single photo wider than the row (a narrow window) fills the row, cropped around its centre, instead of running off it. A memory carries at most six photos from the database; "+N" counts from the full count.
- A photo's place (`Shot`) holds its shape while loading and when failed (muted "Photo could not load"), on `--line`. The photo fades in (`--fade`) once loaded; with less motion it simply shows.
- The part reads the 900px rule with `matchMedia` (the same query as the CSS), because wide shows a different number of photos, not only a different layout.

**Month headings** (`h2`) are sticky: under the header and the strip of years when narrow (`--bar-h` + 44px), under the header when wide. A jump scrolls the heading to exactly that place and focuses it. A month split across two loaded pages shows its heading once, with the first page.

**The list of years** (a person's page only: the stage has the strip; `navigation` named "Jump to a year or month", the year in view is `aria-current`, its months follow it as buttons named "March 2023"). Wide: fixed down the right edge under the header, `--rail` (64px) wide, years and months 13px, vertical, centred, scrolls when long. Narrow: a sticky strip 44px high under the header, years and months in one row that scrolls along; the open year is scrolled to the start. The year in view is the last month heading above the top of the screen. Pressing a year opens its newest month, pressing a month opens it; both load around it in both directions and say "Loading" or "Could not load, Try again" near the bottom edge while a jump runs or after it failed.

**Wide frame.** 40px left, `--rail` + 24px right for the list of years, months at most 1180px wide. Narrow: 16px gutter on each memory and heading, the strip of years edge to edge.

**Empty and failed** list: a centred heading (24px), one muted sentence, and Try again where it helps (`.tl-note`; the people screens and search use the same one).

## The stage (ticket 118)

`src/Stage.tsx` with `stage.css` (classes `stage`, `scene`, `steps`, `frame`, `photo`, `big`, `set`, `talk`, `panels`, `acts`, `mem-*`, `nm`, `pic`, `gone`, `viewer`). The photo parts (`Pic`, `Viewer`) are in `src/Viewer.tsx`. The root opens the newest memory (`timeline_page` with a limit of 1); `/m/<key>` opens that memory; a missing one shows the missing page. The old memory screen and the home list are gone; the list part (`Memories.tsx`, `MemoryItem.tsx`) stays for a person's page and search. The month page is gone (ticket 120): the strip looks closer, and the old month address opens the stage.

- **Wide (900 px up):** two columns of 1.2 to 0.8 (the right at least 340px), 88px apart, 64px from the sides. The photo is whole, in its own shape, never cropped, inside a 48px padded frame. The right column (`.talk`) scrolls on its own and fades over its last 56px while there is more; it holds a Conversation panel, a Comments panel and the related memories on separate `--s2` panels, and the comment row (`.acts`) is fixed under it.
- **Narrow:** 64px header, the page scrolls, the photo is edge to edge at the first photo's shape (0.8 to 1.5), the panels follow, and Older and Newer are buttons in the top row of the timeline strip, fixed at the bottom (no arrows beside the photo).
- **Steps:** the older and newer buttons (`nav` named "Move between memories") are 48px, in the same place for every memory, disabled at the ends. Left and right arrow keys do the same, and do nothing with a modifier held, in a field, on the timeline track, on a voice or video player, inside "Other years", or while a dialog is open. Stepping replaces the history entry (the way back is kept; the code is `open` in `memory.ts`); the full-screen photo is one Back step. The neighbours and their first photos are fetched ahead (`prefetch`), and the memory on show and its two neighbours are kept for five minutes, so the next memory shows without a wait and a step back asks for nothing; the scene slides in from the side of travel in 400 ms (`slide-in`, `side-in`), and with less motion nothing slides.
- **Photos:** several photos show small versions along the lower edge of the photo (group "Photos", `aria-pressed`); pressing one shows it. Pressing the photo opens the full-screen view with swipe. The caption names the sender of the photo on show with the time and "n / N".
- The head of the column: the back button (only when a list or the quote game sent the friend), the date as `h1`, the chat's name, then the photo count, "Sent by" names and "Other years".
- The conversation is plain lines: a heading (level 4) per run of one sender with the time beside it, lines in 16px, links in the accent, no bubbles. Where the day changes a day line (level 3). A video, voice message, document, GIF or media not in the export is a muted italic line. A conversation of more than twelve messages opens on nine (or around the line a search found, which is marked and scrolled into view); buttons above and below open the rest.
- Names, the chat's name and messages carry `lang="tr"`; a name is a link of 44px (`.nm`) when the person has a lasting id.
- Comments (`Comments.tsx`, ticket 55) are a panel after the conversation; see "Comments" below.
- A photo fades in when it has loaded (`Pic`); one that cannot load is a plain box in its shape.
- The full-screen view: black, whatever the theme. A header with "n / N" and a Close button, arrows on both sides, the photos in a strip that snaps (swipe), Escape and the back button close it, Tab stays inside. With less motion it just appears and goes.
- A memory that is not there, or failed to load: a small page in the `.notice` style.

## The timeline strip (tickets 119 and 120)

`src/Strip.tsx` (`Strip`, `Steps`, `Crumbs`, `Labels`) with `strip.css` (classes `ts ts-top ts-count ts-play ts-crumbs ts-plot ts-bars ts-track ts-mark ts-dot ts-labels ts-peek ts-live`; the stage gets `ts-closer` while looking closer). The position is owned by `src/memory.ts` (`useStrip`, `usePlace`, `open`, `seek`, `showLevel`, `setLevel`, `openMonth`, with `useMemory`, `useNewest` and `prefetch`): the stage and the strip ask only there for counts and places. Ticket 121 adds play; scopes and the other popups are later tickets.

- **Wide (900 px up):** a band under both columns, 212px high (196px when the window is under 780px high; `--ts-h`), with a 1px `--s4` line above it. The columns take the rest and nothing overlaps. The top row (52px) holds the way back at the left (only when looking closer), then play and the count at the right; the 48px arrows stay beside the photo, above the strip. The header gains a muted line "1,480 memories since March 2019" (`.line`, 13px `--mut`, cut with an ellipsis when short of room).
- **Narrow:** the strip is fixed at the bottom (`--ts-h` 164px, and the bottom safe area). Its top row (56px) holds Older, play (a 44px button), the count and Newer (the visible words are short, "Older" and "Newer"; the names stay "Older memory" and "Newer memory"). There are no arrows beside the photo and no header line. Older and Newer are drawn even when the counts cannot be read (the bars and the track are then missing), as a phone has no other way to step. When looking closer the way back has a row of its own (36px) under the top row, so the strip is 200px high (`.stage.closer`, `--ts-h`) and the page's room under it grows by the same; at all years it is as high as before. The page has 8px more room under it than the strip, so the comment field is never covered.
- **Three levels:** all years, one year, one month. The level is in the address, as the query `in`: `/m/<key>?in=2024` is a year, `?in=2024-08` a month, nothing is all years; the root address takes it too. Changing the level replaces the history entry (as stepping does), so Back from the stage leaves it, and a reload, or coming Back to the stage, keeps the level. A value that is not a year or a month, or does not hold the memory on show, is dropped without an error. A year label opens that year; a month label opens that month; days are plain text (there is no fourth level).
- **Play** (ticket 121): a button (`aria-pressed`, named "Play" / "Oynat", a play or pause icon) in the top row. It goes to the next newer memory 4 seconds after the last one is on show (never 4 seconds from the press, so a slow load cannot pile up steps), through the same `step` as the Newer arrow, so each step replaces the history entry and the strip follows to the next stretch; scopes (ticket 122) will reach it by that path. Pressed at the newest memory it goes to the oldest first. It stops at the newest (after that memory has been on show 4 seconds), when a step fails, when a dialog is open, on any press or key except the button's own Enter, Space or press, and when the friend leaves the stage. With less motion nothing slides (the slide is a CSS animation that is off then).
- **The memory on show:** the marker is on the strip at every level. A label of a stretch that holds the memory on show keeps it; one that does not opens the first memory of that stretch. When Older, Newer, a key or the track opens a memory outside the stretch on show, the strip moves to the stretch of the same level that holds it (from January 2021 one step older shows December 2020 at the month level, 2020 at the year level). An address that does not hold its memory is dropped instead (see above).
- **The way back** is a `nav` named "Timeline level": for example "All years / 2024 / August". Each earlier part is a button that goes to that level; the last part is plain text (`aria-current`). It is not drawn at all years.
- **Bars:** 96 slices for all years and for a year, one bar for each day for a month (so the bars line up with the day labels); 2px apart, as tall as the count (the busiest slice fills the height; a slice with none is a 3px stub). Colour `--s4`; the eight bars each side of the marker mix toward `--mut`, more the nearer they are. On load they grow in 200ms (staggered by 3ms); with less motion they do not.
- **Labels** (under the bars, 32px high, 12px, 11px narrow, `--mut`): years at all years ("2019, 212 memories"), the twelve months of a year in the short form of the language ("Jan", "Oca"; named "August 2024, 31 memories"; a month with no memories is shown and its button is off), the days of a month as numbers. Each label is as wide as its stretch of the track, so two never overlap. A number shows only when it fits before the end of the track and clear of the last one shown: a year needs 30px, a month 26px, a day 24px wide or 56px narrow (about every fifth), so a phone with many years keeps some numbers instead of none. The button is still there, and named, without its number.
- **Dots:** when the stretch on show holds 80 memories or fewer, each memory also has a dot at its date, in a row above the bars (the bars stay and move down 22px). A dot is a button named with the date and the first line ("Friday, August 3, 2039, Summer bicycle ride"), 6 to 12px wide (as the room allows) and 22px high, with an 8px round mark in `--soft`; the one on show is 10px, in the accent, with `aria-current`. Pressing it opens that memory. Dots at one place lie on each other in the order of the dates; Tab reaches each. With 81 or more there are no dots. A dot does not take a vertical swipe (`touch-action: pan-y`): a tap opens on lifting, so a finger that scrolls the page over a dot opens nothing. The photo links for the dots are signed once for the stretch, in one request.
- **Preview:** a dot shows a card (`role="tooltip"`, tied to the dot with `aria-describedby`) on pointer hover and on keyboard focus (not on a touch tap): one 56px photo, the date, the place if any and the first line cut to two lines, on `--s1`. It is above the strip, at most 240px wide, never off the side of the window, takes no pointer events, and goes on Escape, on blur and when the pointer leaves. On a touch screen a tap opens the memory.
- **Marker:** a 2px accent line at the date of the memory on the stage; it follows every change. While the place of the memory is not known or cannot be read, or the memory is not in the stretch on show, there is no marker, and with no place no count: they never stay on another memory.
- **Track:** `role="slider"` named "Timeline", `aria-valuenow` the number of the memory in the whole archive, `aria-valuetext` its date. The count ("212 of 1,480") and the header line are about the whole archive at every level. Left and Right (and Down and Up): older and newer; Home and End: the first and last memory of the stretch on show; Page Up and Page Down: one label back or forward (a year at all years, a month in a year, a day in a month: the memory nearest that date in the whole archive, and one step when that is the memory on show). A key with Shift, Alt, Ctrl or Cmd does nothing. The window's arrow keys do nothing while the track has the focus, so a press steps once.
- **Press and drag:** a press opens the memory nearest that date inside the stretch on show, so a press near the edge of a year never lands in another year. A drag keeps opening the nearest one; each change is `quick`: 160ms, a fade, no slide. One request at a time: while one is on its way only the latest wish is kept and asked after it. Past either end of the stretch it is that end's memory, with no request. Every move replaces the history entry. A step made while a place is still being looked for wins over it. A finger opens nothing when it goes down: a tap opens on lifting and a drag starts after 8px sideways (`touch-action: pan-y`).
- **Focus and the screen reader:** after a step, if the focus was in the memory that went away, or on the arrow that became disabled, it goes to the track. A step with nothing focused leaves the focus alone. `.ts-live` (`role="status"`, hidden) says "Now showing <date>, 212 of 1,480" 300ms after the memory has stayed (the count keeps two memories of one day apart); it says nothing on first load, and after a drag only the last.
- **Counts are kept for each stretch** (a level: `''`, `2024`, `2024-08`), each for five minutes, and shared by everyone who shows them. Nothing counted for one stretch is shown for another: while a stretch's counts are on their way there are no bars. The places learned go with the counts of all years (a place does not depend on the level). Each new memory asks again for the counts of the level on show once they are five minutes old, and so does one that failed.
- **Old addresses:** `/timeline/2023-07` (the old month page) opens the stage on the first memory of that month, or when it has none the first memory after it, or else the newest, and replaces itself with that memory's address and `?in=2023-07` (no level when the memory is not in the month). "Other years" on the stage goes to the same month of the chosen year in the same way. On a narrow screen the open list is in the page, stops above the strip and is scrolled into view.
- **Database** (`20261208000000_strip.sql` and `20261209000000_strip_closer.sql`; both read-only, `security invoker` on the `timeline` view, so the same memories and the same order as `timeline_page`: the chat's clock time, then the key; nothing hidden; granted to signed-in people only, nothing for a visitor, `{"total":0}` or null once the session has ended). `timeline_strip(p_from, p_to, p_slices)` returns `total` (the whole archive), `count` (the stretch), `first` and `last` (key, clock time and number of the first and last memory of the stretch), `from` and `to` (the stretch, by default the first memory to a second past the last), `years` and `months` (memories per year and per month of the stretch), `counts` (memories per slice) and, only when the stretch holds 80 or fewer, `memories`: for each, `key`, `at` (clock time), `photo` (path of the first photo's small version), `line` (the one line, up to 300 characters) and `place`. `timeline_place(p_key, p_at, p_from, p_to)` returns `key`, `at` and `position` (the number in the order the arrows step through, ties in key order) for a key, or for the memory nearest a moment (the earlier when both are as near) inside the stretch `p_from` to `p_to` when one is given.

## Comments (ticket 55)

`src/Comments.tsx` with `comments.css` (classes `cm cm-*`). A comment is something written in Ezeli later, so it is set apart from the old chat. Who may add, delete (the writer, or an owner, after one "Delete this comment?" question) and what happens on a failed save or delete is unchanged. Nobody edits.

- A section (region "Comments") under a 1px line, 40px below the conversation: the heading `h2` "Comments" (13px, 600, accent), then one muted line, "Written here in Ezeli, later. Not part of the old chat."
- Each comment is an `article`: a block on `--tint` with a 2px `--mark` line on the left, 12px by 16px padding, 8px apart, square on the line side. The head is the writer's name (13px, 600, Inter Tight) and the date beside it (13px, muted); the text is Newsreader 18px, line breaks kept. The name and the text carry `lang="tr"`.
- Delete is a text button (13px, 600, accent, 44px high) under the text, for the writer and for an owner. Asking: the question, a plain `.btn` "Yes, delete" and a text button "Keep it". A failed delete shows its line in accent text.
- Writing: a label "Add your note", one plain field (Newsreader 18px, `--surface`, 1px `--line`, 6px corners, 3 rows) and one `.btn` "Add comment" on the right, off until there is text. A new comment appears at once below the others and the field empties. A failed save shows a line in accent text under the button.
- Same at both sizes: the section fills the column (the page column narrow, the 420px column wide). No tilt, no shadow, no tape.
- Contrast: accent text on the tint is 4.87 to 1 in dark and 5.38 in light; the muted date 5.65 and 4.84.

## People and a person (ticket 56)

`src/People.tsx` (`PeoplePage`, `PersonPage`) with `people.css` (classes `pp pp-head pp-strip`; do not reuse). No back header on either: the bar's People link is the way back. Both fill `<main class="content">` directly.

- **People.** A page with the heading "People" (`--text-xxl`), then a list (`ul`, label People) of persons. A person is one link (accessible name: the name) holding the name as `h2` (32px, 600, `lang="tr"`) and a strip of up to four photos they sent, most recent first. A 1px `--line` rule above each person, 16px of room around.
- **The strip.** All photos at one height (112px narrow, 160px wide), each starting as wide as its shape (shape kept between 0.8 and 1.5, cropped to fill), 2px apart, 6px corners on the strip. They grow or shrink together, so the strip always fills the width of the card, on a phone too. Photos fade in (`Shot`); a photo that cannot load is a `--line` box. A person with no photos has the name and one muted line "No photos yet". No profile photo, no initials, no circles.
- **Columns.** Narrow: one column, 16px gutter. Wide (900 px up): two columns, three from 1300 px, 40px between columns, 40px gutter, the page 1280px at most (left aligned next to the bar). Order is by name, as before.
- **A person.** The name as `h1` (32px, 600, `lang="tr"`), under it a muted `dl` with "First memory <date>" and "Latest memory <date>", then one muted line "6 photos sent" ("No photos yet" when none). Then the memories: `Memories` with `person`, the same part, the same list of years and month headings as the timeline (the `.tl` frame carries its own gutters, so the header aligns with them: 16px narrow, `--space-6` wide).
- **Loading, empty, failed.** Loading is an empty `<div aria-busy>`. Empty ("Nobody here yet") and failed ("Could not load" with "Try again") are `tl-note` (the timeline's note, shared): a heading, a muted sentence, a button where it helps, centred 64px below the heading (on a person's page the heading is an `h2`: the name is the only `h1`).
- **A person who is not there** is a `.notice` page (name Ezeli, heading "This person is not here", one paragraph, "All memories"), like the memory-missing page. Inside the bar it is as high as the window below the bar on a phone and as the window on a PC.

## Search (ticket 57)

`src/Search.tsx` with `search.css` (classes `sr sr-head`; do not reuse). `old.css` is gone: nothing used it after this screen.

- **Top.** The heading "Search" (`h1`, `--text-xxl`), then one large box (`searchbox`, 56px high narrow and 64px wide, text `--text-xl` narrow and `--text-xxl` wide, `--surface` with a `--line` border; the focus border is the accent), then the hint under it in muted text (60 characters wide at most). The same line holds "Searching" while a search runs and "Only the first 8 words were searched." when words were left out. No back link: the bar leads away.
- **Results.** The timeline's own part and frame (`MemoryItem`, `.tl`, month headings, ends), newest first; no list of years. Narrow: 16px gutter, one block per memory. Wide: the header is 840px at most and lines up with the rows (`--space-6` from the bar), rows as on the timeline.
- **Nothing found, failed.** `tl-note` (heading, muted sentence, a "Try again" button for a failed search): centred on a phone, left aligned with the box on a PC. A failed next page keeps the results and says so at their end with "Try again".
- Matching, the 350 ms pause, Enter for short words, paging and coming back to the same results are unchanged.

## The whole interface (ticket 58)

Nothing of the first look is left: `old.css`, the two old fonts, paper, tape, tilt and handwriting are gone from the styles, the code and the dependencies; no test finds anything by class name. One browser test (`whole-interface.spec.ts`) visits the five screens (timeline, memory, people, a person, search), the private page and the menu at 390, 900, 1440 and 1920 px and checks none scrolls sideways; a second visits them all with the device set to less motion and checks that nothing animates. The pairs of text and surface in both themes were computed from the tokens (not a browser test) and every one is 4.5 to 1 or more.


## Globe (tickets 73 and 74)

- The timeline stays the landing screen. The Globe link opens a separate screen for signed-in friends and loads the map, location results and globe styles on demand. The globe opens on an Earth overview facing a located photo, or the Eastern Mediterranean when the collection has no known locations.
- The map uses an orthographic projection. Neutral ocean and land contrast with terracotta photo markers. The [Natural Earth 1:110m land geometry](https://www.naturalearthdata.com/downloads/110m-physical-vectors/) is bundled in the app from the public-domain v5.1.2 release. The map sends no requests to a basemap provider.
- Drag or use the arrow keys on the focused map to move around. Pinch, use the mouse wheel, or use the zoom buttons to get closer. Reset returns to the overview. Next location cycles through photo locations, including ones on the far side. Button-driven camera changes ease over 180ms and land immediately when reduced motion is enabled.
- Nearby pins share a marker with a photo count. The selection exposes every photo at that marker, including photos at identical coordinates. Only choices near the viewport request thumbnail links. Opening one shows the selected photo in the memory's viewer. Closing the viewer shows its conversation. Back returns to the view and selection held for that browser history entry during the signed-in session.
- The empty state shows the globe with a clear count message. A map or data failure provides an explicit way back to the timeline.
