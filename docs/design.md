# Design

The Graphite look of the one-screen interface (spec: issue 116): Graphite surfaces, Inter, one terracotta accent, and the photos as the only strong colour. Dark is the first theme and light gets equal care. The theme follows the device; there is no switch. This file describes the interface as it is. Ticket numbers appear only where a decision is explained.

## Where the styles live

All in `src/styles/`. The shell and the stage styles load in order from `src/main.tsx`; `places.css` (the small globe and Places) loads with `src/Places.tsx`; the map's code, land shapes and data load when first needed.

| File | Holds |
|---|---|
| `tokens.css` | the tokens below, the base (reset, body, focus, `.btn`, the fade) |
| `shell.css` | the header, the menu, the popup head (`.pop-head`), the scrim, the small pages (`.notice`) |
| `timeline.css` | the note of an empty stage (an archive, a person or a Kept set with no memory) |
| `stage.css` | the stage, the steps and the full-screen photo |
| `strip.css` | the timeline strip, the scope buttons, the buttons of Ask Ezeli and Add memory, the marks |
| `comments.css` | the comments under a memory |
| `ask.css` | the Ask Ezeli popup |
| `jump.css` | the jump box |
| `add.css` | the Add memory popup |
| `places.css` | the small globe, Places, the map and the photo choices |
| `quote-game.css` | the game page |

A screen gets its own file, named for it, using only tokens. Class names of a screen are its own; shared names are those in `tokens.css` and `shell.css` (`.btn`, `.top`, `.sheet`, `.scrim`, `.pop-head`, `.notice`, `.fade-in`), and three that live with their first user: `.ts-live` (`strip.css`; text for a screen reader only, also used by the jump box and Add memory) and `.shot` with `.miss` (`places.css`; the place of one photo, drawn by `Shot` in `photos.tsx`).

## Colour

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#08090A` | `#F7F8F8` | the page, the header, the strip |
| `--s1` | `#101113` | `#FFFFFF` | popups, the menu, the preview of a dot |
| `--s2` | `#16171A` | `#EEEFF1` | panels, the small pages' card, arrows, the strip's buttons |
| `--s3` | `#1C1D21` | `#E5E6E9` | fields, choices, hover |
| `--s4` | `#24262B` | `#D5D7DC` | lines, bars, pressed and chosen fills |
| `--text` | `#F7F8F8` | `#0E0F11` | text |
| `--soft` | `#D0D3D8` | `#3A3E45` | icons, quiet text |
| `--mut` | `#8A8F98` | `#5F646C` | secondary text |
| `--accent` | `#E0734F` | `#A83E1C` | accent for text |
| `--mark` | `#E0734F` | `#C8502D` | accent for rules and marks |

- Text keeps 4.5 to 1 or more against every surface it is put on, in both themes. `--mut` and the accent as text are not put on `--s4` (the words of a photo that did not load, on its `--s4` tile, are `--soft`). `contrast.spec.ts` computes every pair from the tokens it reads off the page. A control that is off (a month with no memory, a button that cannot be pressed yet) is dimmed below that, as WCAG allows for inactive controls.
- No tilt, no texture, no shadow on the page; popups have one soft shadow. Photos are the only strong colour.
- A highlighted word (`mark`) is in the text colour on the mark colour at 24% over what is behind it, which is 9.9 to 1 or more on every surface, a hovered or chosen row included.
- The full-screen photo is black in both themes, with its own text (`#ECECEA`) and accent (`#FFB59D`); both keep 4.5 to 1 on black.
- The old set (`--surface`, `--ink`, `--muted`, `--line`, `--tint`, `--stage`, `--graphite-bg`) is gone; nothing uses a colour that is not a token except the black of the viewer and the shadows.

## Type

Inter (400, 500, 600), `--font`, packaged by Fontsource (`@fontsource/inter`) with its `unicode-range` so the Turkish letters come from the latin-ext part; nothing is fetched from another site. It is the only typeface. Names and chat text carry `lang="tr"`; the page carries `lang` of the labels.

| Token | Size | Use |
|---|---|---|
| `--text-sm` | 13px | small print, hints, counts, the header line |
| `--text-md` | 15px | body, bar |
| `--text-lg` | 18px | the name Ezeli on a small page (17px in the header), lead lines, comments, the quoted line of the game |
| `--text-xl` | 24px | names in the menu, section headings, the game's title |
| `--text-xxl` | 32px | the heading of a small page |

## Spacing and shape

Steps: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16 (the page gutter on a phone), `--space-5` 24, `--space-6` 40, `--space-7` 64. `--radius` 6px for small marks; buttons 12px, panels 16px, popups, the menu and the small pages' card 20px. A button or a field is at least 44 px high on a phone; on a PC the strip's two buttons are 36px. Three things on the strip are smaller at every size, each with a larger way to the same place: the crumbs and the labels under the bars (32px; the bars and the track do the same) and a dot (22px high; a press there opens the nearest memory through the track).

## The two layouts

Wide is a window of 900 px or more, narrow is less. In CSS it is `@media (min-width: 900px)`; there is no JavaScript for it. The wide layout is designed at 1440 px and must hold from 900 to 1920 px; the narrow one from 320 px. No part scrolls sideways at 390, 900, 1440 and 1920 px (`whole-interface.spec.ts` walks the parts in its list), and at 320 px the header's last entry is whole and the year labels do not touch.

- **Narrow:** a 64px header; the page scrolls; the photo is edge to edge at the first photo's shape (0.8 to 1.5), the panels follow; the strip is fixed at the bottom.
- **Wide:** a 72px header; two columns of 1.2 to 0.8 (the right at least 340px), 88px apart, 64px from the sides; the strip is a band under both columns.

With the device set to less motion nothing animates, anywhere (`whole-interface.spec.ts` looks at `document.getAnimations()` and the computed durations).

## The header

One `<header class="top">` with `<nav aria-label="Pages">` and one `<main class="content">` in `src/Shell.tsx`. The header is `--bar-h` high (64px; 72px from 900 px) with a 1px `--s4` line under it. It holds, from the left:

1. the name Ezeli, a link that opens the newest memory;
2. the line saying what is on show (wide only; `.line`, 13px `--mut`, cut with an ellipsis when short of room): "1,480 memories since March 2019" for everyone, "In 12 of 1,480 memories, 6 photos sent" for a person, "12 kept of 774 memories" for Kept (Turkish: "1.480 anıdan 12 tanesinde, 6 fotoğraf gönderdi");
3. the jump box button: a search sign, "Jump to…" and the key hint "/" (a `kbd`) from 900 px; the sign alone on a phone, 44px wide and high;
4. the signed-in person's name, which opens the menu (`Menu: <name>`); on a phone the word "Menu" stands for it.

There is no other link: no Search, People, Globe or Import entry. A screen change is a new `<main>` that fades in (`.fade-in`, 160 ms); stepping between memories keeps the same `<main>`. Every control shows the keyboard focus: a 2px accent outline, 2px offset.

## The stage

`src/Stage.tsx` with `stage.css`. The photo parts (`Pic`, `Viewer`) are in `src/Viewer.tsx`; the small photo place (`Shot`) is in `src/photos.tsx`. The root address opens the newest memory; `/m/<key>` opens that memory; a missing one shows the missing page.

- **Wide:** the photo is whole, in its own shape, never cropped, inside a 48px padded frame. The right column (`.talk`) scrolls on its own and fades over its last 56px while there is more; it holds the head, a Conversation panel, a Comments panel and the related memories on separate `--s2` panels, and the comment row (`.acts`) is fixed under it.
- **Narrow:** the page scrolls; Older and Newer are buttons in the top row of the strip (no arrows beside the photo).
- **Steps:** the older and newer buttons (`nav` named "Move between memories") are 48px, in the same place for every memory, disabled at the ends. The left and right arrow keys do the same, and do nothing with a modifier held, in a field, on the timeline track, on a voice or video player, inside "Other years", or while a dialog is open. Stepping replaces the history entry (the way back is kept); the full-screen photo is one Back step. The neighbours and their first photos are fetched ahead, and the memory on show and its two neighbours are kept for five minutes; a press of Older or Newer made while the next memory is on its way is kept (one, the last). The scene slides in from the side of travel in 400 ms; with less motion nothing slides.
- **The head of the column:** the back button (only when the friend came from the game page or from a related memory; its words are a label, so they follow the language), the date as `h1`, the chat's name (for an added photo with a place: the place), the facts (photo count, "Sent by" names, "Other years"), and the small globe at the top right (see Places).
- **Photos:** several photos show small versions along the lower edge of the photo (group "Photos", `aria-pressed`); pressing one shows it. Pressing the photo opens the full-screen view. The caption names the sender of the photo on show with the time and "n / N". A photo fades in when loaded; one that cannot load is a plain box in its shape.
- **The conversation** is plain lines: a heading (level 4) per run of one sender with the time beside it, lines in 16px, links in the accent, no bubbles. Where the day changes a day line (level 3). A video, voice message, document, GIF or media not in the export is a muted italic line. A conversation of more than twelve messages opens on nine (or around the line the jump box found, which is marked and scrolled into view); buttons above and below open the rest.
- Names, the chat's name and messages carry `lang="tr"`; a name is a link of 44px (`.nm`) when the person has a lasting id, and pressing it chooses that person as the scope.
- **A stage with nothing to show** (an empty archive, an empty Kept, a person in no memory) is a note (`.tl-note`: a heading, one line, and one button: "Everyone" where there is a scope, and "Add memory" in an archive with no memory yet, since the strip that holds that button is not there). A memory that is not there or failed to load is a small page (see below).
- **Back from the stage:** Back leaves the stage after any number of steps. The missing and failed pages offer "Newest memory", which opens the newest memory.

## Comments

`src/Comments.tsx` with `comments.css` (classes `cm cm-*`). A comment is something written in Ezeli later, so it is set apart from the old chat. Any signed-in person adds; the writer or an owner deletes, after one "Delete this comment?" question; nobody edits.

- A section (region "Comments") under a 1px line, 40px below the conversation: the heading "Comments" (13px, 600, accent), then one muted line, "Written here in Ezeli, later. Not part of the old chat."
- Each comment is an `article`: a block on `--s2` with a 2px `--mark` line on the left, 12px by 16px padding, 8px apart. The head is the writer's name (13px, 600) and the date (13px, muted, in the language of the app); the text is 18px, line breaks kept. The name and the text carry `lang="tr"`.
- Delete is a text button (13px, 600, accent, 44px high) under the text. Asking: the question, "Yes, delete" (a `.btn`, 44px high) and "Keep it". A failed delete shows its line in accent text.
- Writing: a label "Add your note", one plain field, and "Add comment", off until there is text. A new comment appears at once below the others and the field empties. A failed save shows a line in accent text.
- **Expand comments** in the stage’s comment row opens the same comments and draft in a centered reader with a scrollable list and the composer below. Collapse, Escape and Back return to the stage and restore focus to the toggle.

## The timeline strip

`src/Strip.tsx` (`Strip`, `Scope`, `Steps`, `Crumbs`, `Labels`) with `strip.css`; the stage gets `ts-closer` while looking closer. The position is owned by `src/memory.ts` (`useStrip`, `usePlace`, `open`, `seek`, `showLevel`, `setLevel`, `openMonth`, with `useMemory`, `useNewest` and `prefetch`): the stage and the strip ask only there for counts and places.

- **Wide:** a band under both columns, 212px high (196px when the window is under 780px high; `--ts-h`), with a 1px `--s4` line above it. The top row (52px) holds Ask Ezeli and the scope buttons at the left, then the way back (only when looking closer), then play, the count and Add memory at the right. The 48px arrows stay beside the photo, above the strip.
- **Narrow:** fixed at the bottom (`--ts-h` 216px, and the bottom safe area). Its first row is Ask Ezeli, the scope buttons and Add memory (52px; one row that scrolls sideways, buttons 44px high, the page never scrolls sideways). Its top row (56px) holds Older, play (44px), the count and Newer (the visible words are short, "Older" and "Newer"; the names stay "Older memory" and "Newer memory"). Older and Newer are drawn even when the counts cannot be read, as a phone has no other way to step. When looking closer the way back has a row of its own (36px), so the strip is 252px high. The page has 8px more room under it than the strip, so the comment field is never covered.
- **Three levels:** all years, one year, one month. The level is in the address as the query `in`: `/m/<key>?in=2024` is a year, `?in=2024-08` a month, nothing is all years; the root address takes it too. Changing the level replaces the history entry, so Back from the stage leaves it, and a reload, or coming back to the stage, keeps the level. A value that is not a year or a month, or does not hold the memory on show, is dropped without an error. A year label opens that year; a month label opens that month; days are plain text.
- **Play** (a button, `aria-pressed`, "Play" / "Oynat", a play or pause icon) goes to the next newer memory 4 seconds after the last one is on show (never 4 seconds from the press, so a slow load cannot pile up steps), through the same `step` as Newer, so each step replaces the history entry; with a scope it walks that person's memories only. Pressed at the newest memory it goes to the oldest in scope first. It stops at the newest (after 4 seconds on it), when a step fails, when a dialog is open, on any press or key except the button's own, and when the friend leaves the stage.
- **The memory on show:** the marker is on the strip at every level. A label of a stretch that holds the memory on show keeps it; one that does not opens the first memory of that stretch. When a step, a key or the track opens a memory outside the stretch on show, the strip moves to the stretch of the same level that holds it.
- **The way back** is a `nav` named "Timeline level": "All years / 2024 / August". Each earlier part is a button; the last part is plain text (`aria-current`). It is not drawn at all years.
- **Bars:** 96 slices for all years and for a year, one bar for each day for a month; 2px apart, as tall as the count (the busiest slice fills the height; an empty slice is a 3px stub). Colour `--s4`; the eight bars each side of the marker mix toward `--mut`, more the nearer they are. On load they grow in 200ms; with less motion they do not.
- **Labels** (under the bars, 32px high, 12px, 11px narrow, `--mut`): years at all years ("2019, 212 memories"), the twelve months of a year in the short form of the language ("Jan", "Oca"; a month with no memories is shown and its button is off), the days of a month as numbers. Each label is as wide as its stretch of the track, so two never overlap. A number shows only when it fits before the end of the track and clear of the last one shown: a year needs 30px, a month 26px, a day 24px wide or 56px narrow. The button is still there, and named, without its number.
- **Dots:** when the stretch on show holds 80 memories or fewer, each memory also has a dot at its date, in a row above the bars (the bars move down 22px). A dot is a button named with the date and the first line, 6 to 12px wide and 22px high, with an 8px round mark in `--soft`; the one on show is 10px, in the accent, with `aria-current`. With 81 or more there are no dots. A dot does not take a vertical swipe (`touch-action: pan-y`): a tap opens on lifting. The photo links for the dots are signed once for the stretch, in one request.
- **Preview:** a dot shows a card (`role="tooltip"`, `aria-describedby`) on pointer hover and on keyboard focus (not on a touch tap): a 56px photo, the date, the place if any and the first line cut to two lines, on `--s1`. It is above the strip, at most 240px wide, never off the side of the window, takes no pointer events, and goes on Escape, on blur and when the pointer leaves.
- **Marker:** a 2px accent line at the date of the memory on the stage. While the place of the memory is not known, or the memory is not in the stretch on show, there is no marker and no count.
- **Track:** `role="slider"` named "Timeline", `aria-valuenow` the number of the memory in the scope, `aria-valuetext` its date. The count ("212 of 1,480", or "12 of 140" for a person) is about the scope at every level. Left, Right, Down and Up: older and newer; Home and End: the first and last memory of the stretch; Page Up and Page Down: one label back or forward. A key with Shift, Alt, Ctrl or Cmd does nothing.
- **Press and drag:** a press opens the memory nearest that date inside the stretch on show. A drag keeps opening the nearest one; each change is `quick` (160ms, a fade, no slide), one request at a time with only the latest wish kept. Every move replaces the history entry. A finger opens nothing when it goes down: a tap opens on lifting and a drag starts after 8px sideways.
- **Focus and the screen reader:** after a step, if the focus was in the memory that went away, or on the arrow that became disabled, it goes to the track. `.ts-live` (`role="status"`, hidden) says "Now showing <date>, 212 of 1,480" 300ms after the memory has stayed; it says nothing on first load.
- **Counts are kept for each scope and stretch** (a level: `''`, `2024`, `2024-08`), each for five minutes, and shared by everyone who shows them. Nothing counted for one stretch is shown for another: while a stretch's counts are on their way there are no bars.
- **Old month address:** `/timeline/2023-07` opens the stage on the first memory of that month, or when it has none the first memory after it, or else the newest, and replaces itself with that memory's address and `?in=` of its month. "Other years" on the stage goes to the same month of the chosen year in the same way.
- **Database** (read-only, `security invoker`, so the same memories and the same order as `timeline_page`: the chat's clock time, then the key; nothing hidden; granted to signed-in people only). `timeline_strip(p_from, p_to, p_slices, p_person)` returns `total`, `count`, `first` and `last`, `from` and `to`, `years` and `months`, `counts` (memories per slice), `marks` (the caller's kept memories, at most 500) and, only when the stretch holds 80 or fewer, `memories`: for each, `key`, `at`, `photo` (path of the first photo's small version), `line`, `place` and `kept`. `timeline_place(p_key, p_at, p_from, p_to, p_person)` returns `key`, `at` and `position` for a key, or for the memory nearest a moment inside the stretch.

## Scopes

A scope is whose memories the stage and the strip show: everyone, one person, or the friend's own kept memories. It is in the address as `?of=<id>` (with `&in=2024-08`; no value means everyone); a person is by their lasting id, and Kept is `?of=_kept` (a lasting id is lowercase letters, digits and hyphens starting with a letter or digit, so a value with a leading underscore never is one).

- "Everyone", one button for each person and "Kept" are in the strip's first row (a `group` named "Whose memories"; the chosen button is `aria-pressed`, `--s4` with an inset 1.5px `--accent` ring, so it reads as chosen in both themes). On a wide screen the row gives way to the window (play and the count are never pushed out) and the mouse wheel scrolls the names that do not fit.
- A person is in a memory when they sent a photo or a message in it (hidden things count for nothing). With a scope chosen the bars, labels, dots, first and last, the count, Older and Newer, the keys, the track, play, "look closer" and the old month address all use only that scope's memories. When the memory on show is not in it the stage goes to the nearest older one, or the oldest when none is older. Of two names pressed one after the other the last one wins, and a request that failed changes nothing. A scope change replaces the history entry.
- `?of=` with an id that is not a person of the group shows the "This person is not here" page. A person who is in no memory gets the empty note ("No memories yet") with an "Everyone" button.
- Old addresses: `/people` opens the stage with everyone; `/p/<id>` opens that person on their newest memory.
- Related-memory links leave the scope; "Other years" keeps it and offers only the years the scope has that month in.
- `timeline_strip`, `timeline_place`, `memory_detail` and `timeline_page` all take the scope as `p_person` and use one predicate (`private.scope_memories`).

## Keep

A friend's private mark on a memory. Not a like: nobody else sees it, nothing counts it for anyone else. `src/Keep.tsx`, with the state and the saving in `src/memory.ts` (`useKept`, `setKept`, `forPerson`).

- **The button** sits in the row at the foot of the stage's right column (wide) and beside the comment field (narrow): field, send, Keep, then What if; in a row narrower than 520px the field and send take the first line, so Keep and What if stay together on the second. A small outlined bookmark, 44px high, on `--s2`, with the word "Keep" ("Sakla"). The word says the state, so the button is not `aria-pressed` as well. When kept the word is "Kept" ("Saklandı"), and the word and the icon take `--accent` and the icon is filled. A press shows the new state at once; a second press undoes it. A save that fails puts the button back and shows a line (`role="alert"`) "Could not save your keep. Try again.". Saves go one after another for each memory, so two fast presses end in the state of the last.
- **The table** `keeps`: a person and a memory, once per pair, with `created_at`. The person is the caller (`private.current_person_id()` is the column's default), as with comments. A person reads, adds and removes only their own rows; a visitor and an ended session read nothing. A keep follows its memory to the heir when an import regroups (`followsMemory` in `cli/import/regroup.ts`), and hiding a memory (or its last photo) removes its keeps for everyone.
- **The Kept scope** is the last button of the scope row. Everything a person scope does applies. The wide header says "12 kept of 774 memories". Choosing Kept with nothing kept changes nothing and shows a line "Nothing kept yet. The Keep button under the conversation keeps a memory." (it goes on the next press or key, or after 5 seconds). A `?of=_kept` address with nothing kept shows the empty note. Un-keeping inside the scope leaves the memory on show until the friend moves; un-keeping the last kept memory goes to Everyone with that memory on show. Choosing Kept waits for a keep that is still being saved.
- **Marks on the strip,** in every scope and at every level. With dots the dot of a kept memory is filled with `--mark`; the dot on show keeps its accent fill and has an accent ring; the dot's name gains "kept" last. With no dots a small `--mark` mark (4 by 8px, `data-mark`, decoration with no name) sits above the bars at each kept memory's date, at most 500 per stretch (beyond that, evenly spread).
- **Privacy on one browser.** The client keeps counts and places for each scope and the memories it has loaded; they are forgotten whenever another person is signed in (`forPerson`), so nothing kept by the first person shows for the second.

## Ask Ezeli

The popup of the archive assistant and What if. `src/Ask.tsx` with `ask.css`; its open state and Back step are in `src/Stage.tsx`, the marks in `src/memory.ts` (`showSources`, `loadSource`) and `src/Strip.tsx`.

- **The button** "Ask Ezeli" ("Ezeli’ye sor", `aria-haspopup="dialog"`, `aria-expanded`) is at the left of the strip's top row (wide) and of the scope row (narrow), 36px high (44px narrow), `--s2`, with a small accent spark. It is `flex: none`, so with twelve names the scope row gives way, never play or the count. A press on it while the popup is open closes it. "What if?" is also a button in the stage's comment row, 44px high like Keep; it opens the popup on its part.
- **The popup** is a `dialog` named "Ask Ezeli" on `--s1`, 20px corners, 380px wide, above the strip at the bottom left (wide, 600px high at most), with the shared head (`.pop-head`: a heading and a 44px close button) and two tabs: "Ask the archive" and "What if?". The two tabs are one Tab stop, and the arrow keys go between them. From 1180px the stage's left padding grows by 412px so nothing is covered; from 900 to 1179px it may cover the left of the stage. Narrow: a sheet 8px from the sides, above the strip, 260 to 520px high; in a window under 760px high it covers the strip, so an answer has room.
- **Expand** opens either tab in the centered reader. It is up to 760px wide and 690px high, with safe-area insets on phones. The log gets its own scroll above the composer. On narrow or short windows the tab scrolls as one column. Collapse preserves both drafts and results. Opening a source reveals its memory in the compact layout on wide screens and closes Ask Ezeli on phones. The textarea focus outline sits inside the field in both layouts.
- **Ask the archive:** one question up to 500 characters, answers one after the other (the question on the right on `--s4`, the answer on `--s3` on the left). The disclosure line is beside the send button and describes the field and the button (`aria-describedby`). A new question is brought to the top of the log. The sources of an answer are chips (a 32px photo and the date, 44px high), links that open the memory on the stage in the scope Everyone at the level on show. An answer without sources has no chips. A pending question shows "Loading"; a failed one shows "Could not load" and "Try again".
- **What if:** shows the photo it is about, an optional premise up to 500 characters, the disclosure line, "Generate story", then the story's title and text. It starts again when the photo on show changes. A failed story shows the failure line and "Try again".
- **The shared limit:** one line under the tabs, "AI is busy. Try again in Ns." counting down every second for the eye (a screen reader is told once), and both send buttons and "Try again" are off; the stage stays usable. A question that met the limit goes back to its field.
- **Marks on the strip:** while the archive part is open and shows an answer, each of its sources has a ring (10px, 2px `--text` edge, `--bg` inside, `data-source`, decoration with no name) on the baseline of the bars, at its date. Kept marks are above the bars, so the two never look alike and a memory can have both. Closing the popup, or the What if tab, clears them.
- **Memory:** questions, answers and stories live in the popup's state, so they stay while the friend browses and are gone after a reload; nothing is stored.

## The jump box

`src/Jump.tsx` with `jump.css`; the popup code it shares is `src/popup.ts`.

- **Opening.** The header button "Jump to…" ("Şuraya git…", `aria-haspopup="dialog"`, `aria-expanded`). Also Ctrl or Cmd with K (the same key on the open box closes it), and the slash when no field has the focus; never over another dialog (the menu, the full-screen photo). Over the popup of Ask Ezeli it first leaves that one. It opens over the page it is asked on (the game page too): closing it stays there, and a choice goes to the stage as a new history entry, so Back leads back to that page. The old address `/search` replaces itself with `/` and opens the box.
- **Look.** A `dialog` named "Jump to…" on `--s1` with 20px corners, over the dimmed page (`.scrim`). Wide: 640px, centred, 24px under the header, 560px high at most. Narrow: a sheet at the top, 8px from the sides. One field (56px, 18px text, `--s3`, accent focus ring) and a close button (44px). Under it a scrolling body (`.jump-body`): the hint (muted, while the typed words wait for Enter), then groups with small capital titles (muted, 12px): Years, Months, People, Lines and comments. An option is 48px high at least, `--s3` on hover and when chosen with a 3px accent bar at its left. A line shows the writer and the date (muted, 13px) over the words (15px, three lines at most) with the matched words marked. Years and months carry their count of memories.
- **Roles.** The field is a `combobox` (`aria-controls`, `aria-activedescendant`, `aria-autocomplete="list"`); the results are a `listbox` of `option`s in named groups. A line is a link to its memory (an `a` with `role="option"`, out of the Tab order), so a modified click is left to the browser. Up and down move through the options, Enter chooses; Enter with none chosen searches (for words of one or two letters).
- **Empty:** the years and the people of the scope on show. **Typed:** the years and months whose label has each word at the start of a word, the people by name, and the lines and comments: word starts, capital letters ignored, Turkish letters folded, searched 350 ms after the last key (Enter for words of one or two letters, signs and emoji), at most the first 8 words with a note when more were typed, 20 at a time with more as the list is scrolled to its end, "Searching", "Nothing found" with a line of advice, and "Could not load" with "Try again". A memory found only by a name, or by words in different lines, has no line to show; a page that adds no line stops the loading by itself and a quiet button "Look in older memories" goes on. One live region says "Searching", then "N lines found" or "Nothing found".
- **Choosing.** The box leaves through its Back step, then: a line opens its memory at that line in the scope Everyone, the words marked; a person sets the scope; a year or month opens the strip at that level. The history entry of the stage is replaced, as by any step, so Back leaves the stage.

## Places

- **The small globe** sits at the top right of the stage's right column, beside the date: a round button, 96px from 900 px and 72px narrow, on `--s2` with a 1px `--s4` ring. The header is a grid of two columns: the date and the place share their lines with the globe (16px apart), and the facts line and everything after it run under the globe at the full width. It is a button named "Open Places"; when the memory has a located photo its name says so. It turns to where the photo on show was taken (the first located photo of the memory when that photo has none) and lights a terracotta marker there; a memory with no located photo lights none and the globe turns back to the whole world. It starts where the last one rested. The turn eases over 180ms; with less motion it lands at once. It asks for one memory's located photos 200ms after that memory is on show, keeps the answer for the session, and its code is part of the map chunk, so it never holds up the stage; until the chunk is there a plain round placeholder of the same size shows, and if the chunk cannot load the stage is unchanged.
- **Places** is the full globe with every located photo. Wide: a card of up to 1040px under the header, the map on the left and, on the right, the count, the controls (zoom out, zoom in, Reset view, Next location) and the photo choices; narrow: a sheet over the page, one column that scrolls. The photo choices of a marker are tiles (four by three, at least 92px wide) under a line that counts them ("93 photos in this area"), each with its sender's name under it. Choosing a photo leaves through the Back step and then opens the photo's memory on the stage (scope Everyone) with that photo on show; the anchor of a choice (`/m/<key>#photo=<id>`) does the same in another tab.
- The old address `/globe` opens the stage with Places open.
- The map uses an orthographic projection with Graphite tokens only (sea `--s2`, land a mix of `--mut` and `--s2`, markers `--mark` and `--accent`), so both themes work. The Natural Earth 1:110m land geometry is bundled in the app (public domain, v5.1.2). No request goes to a basemap provider.
- Drag or use the arrow keys on the focused map to move around. Pinch, the mouse wheel and the zoom buttons get closer. Reset returns to the overview and clears the choice. Next location cycles through photo locations, including ones on the far side. Camera changes by button ease over 180ms and land at once with less motion. Nearby pins share a marker with a photo count. Only choices near the viewport request thumbnail links.
- The empty state keeps the map and says "No located photos yet" with a count of 0. A map or data failure says so, with "Try again" (for data) and "Back to the memory". Hidden photos are not on the map.

## Add memory

The photo form as a popup, for a friend's own photos. `src/AddMemory.tsx` with `add.css`; its button is in `src/Strip.tsx`, its history step in `src/route.ts`, the move to a saved memory in `src/memory.ts` (`added`). The server function is `import_photo`.

- **The button** "Add memory" ("Anı ekle", `aria-haspopup="dialog"`, `aria-expanded`) is at the right of the strip's top row (wide), after the count: 36px high, `--s2`, a small accent plus. Narrow it is a round 44px button with the plus alone (the words stay for a screen reader), at the right end of the row of Ask Ezeli and the scope buttons. It is `flex: none`. Where there is no strip (an empty archive, an empty Kept scope, a person in no memory) the same words are a button in the empty note.
- **The popup** is a `dialog` named "Add memory" on `--s1`, 20px corners, 400px wide, above the strip at the bottom right (wide, 640px high at most). Narrow: a sheet 8px from the sides and the bottom, over the strip, at least 264px high so the whole strip is covered. The body (`.add-body`) scrolls; the head (`.pop-head`) stays. "Choose photos" is one plain button on `--s3`, 48px high (the browser's own file control is not shown); with no photo chosen a line under it says that each saved photo becomes a memory of its own. Each photo is a card on `--s2` with a small preview and its file name, then the fields on `--s3` (date and time taken, place, comment) and "Save photo" and "Cancel"; every control is at least 44px high.
- **State:** the component stays mounted while closed (`hidden`, with no `dialog` role), so the photos chosen and the text typed are still there when it opens again, until a reload.
- **Saving:** a failed save or a file that cannot be read says so in the card and the popup stays. After a save the stage goes to the new memory in Everyone with all years on show (`added` asks for every count again). While other photos wait in the form the popup stays open and the stage moves under it; when the last one is saved the popup leaves through its Back step first. A save that ends after the friend closed the popup still moves the stage; one that ends while something else is over the stage only counts again and moves nothing.
- The old address `/import` opens the stage with the popup open.

## The popups

Ask Ezeli, expanded comments, the jump box, Places, Add memory, the menu and the full-screen photo are all popups, with one set of rules (`src/popup.ts`, `usePopup`: focus, Tab, Escape; the menu and the viewer keep their own copies of the same behaviour).

- **One history entry each.** Opening pushes one entry (`layer` in `history.state`: `ask`, `comments`, `jump`, `places`, `add`); Back, Escape and the close button all leave through it, so closing is exactly one Back step. Forward to the entry, or coming back to it from another page, opens the popup again; a reload closes it. The full-screen photo is one Back step too.
- **Focus.** The popup holds the focus: the close or collapse button gets it first, Tab and Shift+Tab stay inside, and when it closes the focus goes back to the button that opened it (or to a sensible neighbour when that one is gone).
- **Escape** closes the top popup only: not while the full-screen photo is over it (that closes first), and the box of another popup is not opened over it (opening one leaves the other first).
- **The stage moves under it** (a step, a press on the strip, a save): the history entry before the popup's takes the memory now on show as the popup's entry is left, so closing never throws the stage back. A chip or a choice in a popup leaves the entry first and opens its memory in the one before, so Back stays on the memory.
- **The head** is shared (`.pop-head` in `shell.css`): a heading and a 44px round close button, so every popup has the same one.
- **Look:** `--s1`, 20px corners, one inset 1px `--s4` line and a soft shadow; the scrim (`.scrim`) dims the page behind a sheet or a centred box. With less motion a popup just appears and goes.

## The full-screen photo

Black, whatever the theme, over the page (`.viewer`, in `src/Viewer.tsx`). A header with "n / N" and a Close button, arrows on both sides, the photos in a strip that snaps (swipe), keys for the previous and next photo, Escape and the back button close it, Tab stays inside. Every photo is shown whole, tall or wide, upright or sideways. A photo whose link has run out asks for fresh links once; when that fails too it is a plain box in its shape. With less motion it just appears and goes.

## The menu

A dialog (`role="dialog"`, `aria-modal`) card of 360px at most, over a dimmed page: 8px under the header, centred on a phone and 64px from the right side on a PC, on `--s1` with a `--s4` line and 20px corners; opened by the header's person button (accessible name `Menu: <name>`). It holds, in order: "Signed in as", the name, the owner mark for an owner, the language switch (Türkçe and English, each in its own language, `aria-pressed`, on `--s3`, the chosen one with a 2px `--mark` ring), and the sign-out button. The close button is first; Tab stays inside; Escape and the dimmed page close it and the focus goes back to the button. It fades in and out (`--fade`, 160 ms). Closing it twice is one close. A language that cannot be saved shows one line in the current language.

## The game and the small pages

- **Who said it?** (`QuoteGame.tsx`, `quote-game.css`, classes `qg`, `qg-go`; at `/who-said-it`, with no link in the header): a quiet page under the header, in a column of 560px at most, centred. The title (24px). One question at a time: the line on a `--s2` panel with a 1px `--s4` line and 16px corners (18px text, 24px at weight 500 from 900 px; line breaks kept), then the choices as full-width buttons (`.qg-go`: 56px high, `--s3`, `--s4` on hover). The reveal is one plain line (18px, `--text`) with the link "Open memory" (a `.qg-go`) and a full-width Continue (`.btn`). The score is one plain line with each question's line as a `.qg-go` link to its memory. The unavailable state is one plain line. Nothing scrolls sideways from 320px up. A result opens its memory on the stage at its line, and the stage's head shows "← Who said it?"; going back (that button or the browser's Back) returns to the game at the same point: the reveal or the score is kept in memory for the visit. A reload forgets it.
- **The small pages** (private, bad link, failed, missing memory, missing person; `Notice.tsx`, `.notice`): one card of 480px at most, centred in the window (under the header for a missing memory or person), on `--s2` with a 1px `--s4` line and 20px corners, 40px by 24px inside. In it, centred: the name Ezeli (18px, `--mut`; left out under the header, which already shows it), the heading (`--text-xxl`), one short paragraph (`--mut`, 36 characters wide at most) and, where there is something to do, `.btn` buttons ("Try again" on the failed page, "Newest memory" on a missing one). `.btn` is the one plain button: a `--text` fill with its words in `--bg`, 44px high at least, 12px corners. A loading screen is an empty `<main aria-busy>` on `--bg`.
- A person who is not there (`?of=` or `/p/` with an id that is not a person of the group) is the "This person is not here" page. A person who is in no memory shows the empty note, not this page.

## Labels

Every label is in Turkish and English (`src/i18n.ts`: `const en`, `type Labels = typeof en`, `const tr: Labels`), so a key missing from one language is a type error. A screen uses one language only: the person's choice, else the browser's (Turkish if the phone is set to Turkish, otherwise English). Messages and comments are never translated; dates are written in the language of the app. Names carry `lang="tr"`.

## What the tests may rely on

The tests find things as a friend or a screen reader does: by role and accessible name (`getByRole`), by label and by text, through the helpers in `tests/browser/support.ts`. They wait for an answer before asserting absence, wait on a condition instead of a fixed time where one exists, poll `page.url()`, compare addresses rather than dates, and read computed styles against tokens read from the page.

A few things are found by class or attribute, because they have no role or name a friend would meet, or because the test measures them:

- **Scroll and size boxes:** `.talk` (the column that scrolls on its own), `.jump-body` and `.add-body` (the scrolling bodies of two popups), `.qg` (the game's column), `.notice > div` and `.notice h1 + p` (the card of a small page and its paragraph, whose size and colours are measured), `.photo` (the frame of the photo), `.ts-labels` and `.ts-count` (the labels under the bars and the count, measured for overlap), `.when .place` and `.when .facts` (two plain lines of the head), `header .line` and `header nav` (the line and the bar, which have no name of their own), `.add-pick` (the Choose photos button, measured for its height).
- **Drawn marks with no name** (decoration hidden from a screen reader, so there is nothing to name): `.globe-mini`, `.globe-dot`, `.globe-pin`, `[data-mark]` (a kept mark on the strip), `[data-source]` (a source ring) and `[data-count]` (a bar's count).
- **Attributes that are the thing itself:** `[aria-busy]` (a loading screen), `[lang]` (the language of a name or a message), `[role="option"][aria-selected]` and `[role="status"]`.

Everything else, buttons, links, headings, dialogs, groups, the slider and its value, is found by role and name. A new test finds its thing that way first, and adds a class only for one of the reasons above.
