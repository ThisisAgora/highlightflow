# HighlightFlow

Bookmark-based highlight reels for YouTube. Paste a video URL, mark start/end
points, name them, and play only those moments back-to-back — a virtual edit
that never creates a new video file.

> **What it stores:** video id, public metadata (title, channel, thumbnail URL,
> duration) and your timestamps/notes/tags. **What it never does:** download,
> store, re-upload or transcode video. All playback goes through the official
> YouTube IFrame Player API, so YouTube's embed rules (age gates, embedding
> disabled by the owner, ads) still apply.

---

## Desktop app (Windows)

HighlightFlow ships as a normal Windows program. Your highlights are stored
**only on your computer**, and the internet is used only to stream the video
from YouTube.

### Install

Run `release/HighlightFlow-Setup-0.1.0.exe`. It installs per-user (no admin
needed) and adds Start-menu and desktop shortcuts.

> The installer isn't code-signed, so Windows SmartScreen may say "Windows
> protected your PC". Click **More info → Run anyway**. Signing requires a
> code-signing certificate (see electron-builder's `win.certificateFile`).

### Where your data lives

| What                     | Where                                         |
| ------------------------ | --------------------------------------------- |
| Highlights database      | `%APPDATA%\HighlightFlow\highlights.db`       |
| Server log (for support) | `%APPDATA%\HighlightFlow\logs\server.log`     |

**File → Open Data Folder** opens it. Back up `highlights.db` to back up
everything. Uninstalling keeps your data.

### Sharing without a server

The desktop app has no public web address, so the editor's **Export** button offers:

- **Export file**: a small `.highlights.json` file. The recipient clicks
  **Import highlights file** in their library to get an identical, editable copy.
- **Copy timestamp list**: plain text with clickable `youtu.be/…?t=` links, for
  people who don't have the app.

### How it works

```
HighlightFlow.exe (Electron)
 ├─ main process: electron/main.cjs
 │    picks a free port, starts the bundled server, opens the window,
 │    sends external links (YouTube logo, etc.) to your normal browser
 └─ resources/
      ├─ server/        Next.js standalone build (UI + API + Prisma)
      └─ migrations/    SQL applied to highlights.db on startup
                        (src/instrumentation.ts → src/server/desktop-migrations.ts)
```

YouTube embeds need a real `http://` origin, so the UI is served from
`127.0.0.1` instead of `file://`. The server listens only on localhost.
Background throttling is turned off so a reel keeps playing, and keeps switching
clips, while the window is minimized or covered.

### Developing / building the desktop app

```bash
npm install
npx prisma migrate dev     # dev database (prisma/dev.db)
npm run desktop            # Electron window running `next dev` (hot reload)
npm run desktop:build      # → release/HighlightFlow-Setup-<version>.exe
```

After a schema change, run `npx prisma migrate dev --name <change>`. The new
migration folder is shipped automatically, and every installed copy applies it
on its next launch.

---

## Web version

The same code also runs as a website, with read-only share links. Everything
below applies to running it that way.

## Quick start

Requires **Node.js 20+** (22 LTS recommended).

```bash
npm install                     # also runs `prisma generate`
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env
npx prisma migrate dev          # creates prisma/dev.db (SQLite)
npm run dev                     # http://localhost:3000
```

Production:

```bash
npm run build
npm run db:deploy               # apply migrations on the target database
npm start
```

| Script              | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm run dev`       | Next.js dev server                            |
| `npm run build`     | `prisma generate` + production build          |
| `npm test`          | Unit tests (playback engine, parsing, search) |
| `npm run typecheck` | `tsc --noEmit`                                |
| `npm run lint`      | ESLint (next/core-web-vitals)                 |
| `npm run db:studio` | Browse the database in Prisma Studio          |

---

## Using it

1. **Paste a YouTube URL** on the home page (`watch?v=`, `youtu.be/`, `/shorts/`, `/live/`, `/embed/` or a bare id).
2. **Mark highlights** while watching:

   | Key            | Action                                              |
   | -------------- | --------------------------------------------------- |
   | `S`            | Mark start at the current time                      |
   | `E`            | Mark end                                            |
   | `A`            | Add highlight (uses "now" as the end if none marked) |
   | `N`            | Focus the highlight name field                      |
   | `Space` / `K`  | Play / pause                                        |
   | `←` / `→`      | Seek ±5 s                                           |
   | `Ctrl/⌘ + S`   | Save now                                            |
   | `Esc`          | Leave the current text field                        |

3. **Organise**: edit title/times/notes/tags inline, drag the grip to reorder,
   delete with undo, and search titles, notes and tags (`#tag` matches tags only).
4. **Play Highlights** plays every clip in order; ▶ on a card plays one clip.
5. **Share** gives a read-only link: `/highlight/project/<shareId>`.

Changes autosave about a second after you stop editing. **Save Project** (or `Ctrl/⌘+S`) saves immediately.

---

## Architecture

```
prisma/
  schema.prisma                  VideoProject + Highlight models
  migrations/                    SQL migrations (SQLite)
src/
  app/
    page.tsx                     Home: paste URL + recent projects
    project/[id]/page.tsx        Editor (server-loads project → <ProjectEditor/>)
    highlight/project/[shareId]/ Read-only share page (+ OpenGraph metadata)
    api/                         REST route handlers (see below)
  components/
    editor/                      ProjectEditor, MarkerPanel, ShareDialog, reducer…
    highlights/                  HighlightList (dnd-kit), HighlightCard, edit form
    player/                      YouTubePlayer shell, Timeline, PlaybackControls
    viewer/                      ProjectViewer (read-only)
    ui/                          shadcn/ui primitives
  hooks/
    use-youtube-player.ts        IFrame API lifecycle, state, stable controls
    use-highlight-playback.ts    React binding for the playback engine
    use-autosave.ts              Debounced, serialised, revision-based autosave
    use-keyboard-shortcuts.ts
  lib/
    playback/engine.ts           ⭐ Framework-agnostic highlight playback engine
    youtube/                     URL parsing, IFrame API loader, player states
    validators.ts                Zod schemas shared by API + client
    search.ts, time.ts, …
  server/                        server-only: Prisma, repositories, auth, AI hooks
```

### Playback engine

`src/lib/playback/engine.ts` keeps a queue of `{start, end}` segments and
drives the **existing** player (no reloads, no page refreshes):

1. `seekTo(start)` → `play()`.
2. A 50 ms ticker reads `getCurrentTime()`. When `time ≥ end − 0.12s` it moves
   to the next segment.
3. Contiguous segments (next start ≈ current position) skip the seek entirely,
   so back-to-back clips play without a hitch.
4. Right after a seek it ignores stale playhead readings until the seek lands,
   so it can't skip ahead by mistake. YouTube's `ENDED` event also advances
   the queue.
5. Edits made mid-playback (reorder, retime, delete) are synced into the live queue.

The engine only talks to a 4-method `PlayerAdapter`, so it's unit-tested
without a browser (`src/lib/playback/engine.test.ts`).

### REST API

| Method | Route                                     | Purpose                                           |
| ------ | ----------------------------------------- | ------------------------------------------------- |
| GET    | `/api/projects`                           | Recent projects                                   |
| POST   | `/api/projects` `{url}`                   | Create from a YouTube URL (fetches oEmbed metadata) |
| GET    | `/api/projects/:id`                       | Full editable project                             |
| PATCH  | `/api/projects/:id` `{title?, durationSeconds?}` | Update metadata                            |
| PUT    | `/api/projects/:id` `{title?, durationSeconds?, highlights[]}` | Save the whole document (used by autosave, transactional) |
| DELETE | `/api/projects/:id`                       | Delete project + highlights                       |
| GET    | `/api/projects/:id/highlights`            | List highlights                                   |
| POST   | `/api/projects/:id/highlights`            | Append a highlight                                |
| PUT    | `/api/projects/:id/highlights/reorder` `{ids}` | Reorder                                      |
| PATCH  | `/api/highlights/:id`                     | Update a highlight                                |
| DELETE | `/api/highlights/:id`                     | Delete a highlight                                |
| GET    | `/api/share/:shareId`                     | Public read-only project (never exposes the edit id) |
| POST   | `/api/projects/import`                    | Create a project from an exported `.highlights.json` file |
| GET    | `/api/health`                             | Readiness probe (used by the desktop shell)       |
| POST   | `/api/projects/:id/ai-highlights`         | AI extension point — returns `501` for now        |

All inputs are validated with Zod. Errors come back as `{ "error": "message" }` with a matching status code.

### Access model (no auth yet)

- The **editor URL** `/project/<id>` is the edit capability, and the **share URL**
  `/highlight/project/<shareId>` is read-only. Both IDs are independent 128-bit
  random tokens (`src/server/tokens.ts`), so neither can be derived from the other.
- The home page lists recent projects. This is fine for a single-user or local
  MVP. Once deployed publicly, add auth (below) so people only see their own projects.

---

## Extending

### Authentication (Clerk / Auth.js)

Everything goes through `src/server/auth.ts`:

- `getCurrentUser()` — currently returns `null`. Return `{ id }` from Clerk's `auth()` or Auth.js's `auth()`.
- `canEditProject()` — already enforces `ownerId` when set.

New projects automatically store `ownerId`, and `listProjects()` filters by it.
Add the provider's middleware and sign-in UI, and you're done.

### AI highlight generation

`src/server/ai/types.ts` defines `TranscriptProvider`, `HighlightGenerator` and
`GeneratedHighlight` (categories: key concepts, main arguments, action items,
summary moments). Register implementations in `src/server/ai/index.ts`. The
route `/api/projects/:id/ai-highlights` and the editor's **Generate with AI**
button are already wired up. Generated clips are saved with `source: "ai"`
and get an "AI" badge.

> Use an official transcript source (e.g. the YouTube Data API captions endpoint
> with the owner's authorisation, or text the user supplies). Don't scrape.

### Migrating to PostgreSQL

1. In `prisma/schema.prisma`, set `provider = "postgresql"`.
2. Set `DATABASE_URL="postgresql://user:pass@host:5432/highlightflow"`.
3. Delete `prisma/migrations` (they're SQLite-specific) and run `npx prisma migrate dev --name init`.
4. Optional: change `Highlight.tags` to `String[]` and drop the JSON encode/decode in `src/server/projects.ts`.

No application code depends on SQLite.

---

## Known limitations

- Playback precision is roughly ±0.1 s, the limit of polling the IFrame API. Timestamps are stored in whole seconds.
- Videos whose owners disable embedding can't be played. The player shows a clear message.
- In background tabs, browsers throttle timers to about 1 s, so clip transitions can overshoot slightly while the tab is hidden.
