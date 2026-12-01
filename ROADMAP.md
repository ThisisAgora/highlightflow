# HighlightFlow roadmap: safer saving, bookmarks and learning notes

Agreed 2026-12-01 in a design interview ("grill-me").

**Status:** Phases 0–3 done and merged (2026-12-01). Phase 4 built on branch `phase-4/library-view` (2026-12-01, app version 0.4.0). That completes the agreed roadmap; see "Deferred" for what's next.

Notes for later phases:
- Tags on a moment are listed alphabetically (the old JSON lists kept typing order).
- The "pause while I write a bookmark note" choice is remembered per computer (browser storage), not in the library.
- Video notes are saved with whichever project is open; two projects on the same video open at once would overwrite each other's video notes (last save wins).
- The Library view loads up to 10,000 moments at once and filters in the browser. Fine for one person; page it on the server if a library grows far beyond that.
- Library date filters use the date a moment was added (created), not last edited.

## Goals and constraints

- **User:** one person, one Windows PC. Design stays open to sharing later, but nothing is built for it now.
- **Storage:** local only (SQLite at `%APPDATA%\HighlightFlow\highlights.db`), protected by backups and a whole-library export. No cloud sync.
- **One core concept: the moment.** A timestamp on a YouTube video with an optional end time, title, notes and tags.
  - A **bookmark** is a moment with no end time.
  - A **clip** is a moment with an end time.
  - A **highlight reel** is an ordered collection of moments.
  - **Learning notes** are the same moments viewed as a notebook.
- **Library model:** every video and its moments are stored once. Collections (projects/reels) reference moments; they never copy them.

## What exists today (for reference)

- Electron 45 + Next.js 15 + Prisma/SQLite. Each project is one video plus its highlights.
- Highlights already have notes (10k chars) and tags (JSON string, max 20). Search covers title, notes and tags.
- Autosave runs 800 ms after an edit; Ctrl+S saves immediately. Each save replaces the whole document (last write wins).
- Gaps: no backups, failed saves aren't retried, the window close may drop an in-flight save, no git, `endTime > startTime` required, times are whole seconds.

## Phases

Each phase ends with a commit and a few days of real use before the next one starts.

### Phase 0: Setup
- Install Git for Windows (`winget install Git.Git`), `git init`, commit the code as it is today.
- Optional: push to a private GitHub repo as an off-site copy.

### Phase 1: Safety
- **Database backups:** copy `highlights.db` on each launch, keep 7 daily copies, and always copy before any schema migration. Copies go in a `backups` folder next to the database. Add menu items "Back up now" and "Restore from backup…".
- **Save hardening:**
  - retry failed saves with an increasing wait;
  - show a clear "not saved" banner when saving fails;
  - make closing the window wait for the final save before the server stops;
  - detect conflicts between windows (revision/`updatedAt` check) instead of last write wins.
- **Whole-library export/import:** one versioned `.json` file containing every project, highlight and note.

### Phase 2: Data model
- New tables: **Video** (YouTube metadata + overall notes), **Moment** (video, start, optional end, title, notes, `source`), **Collection** (name, description, shareId), **CollectionItem** (ordered moment references), **Tag** + moment–tag join.
- Times stored to a tenth of a second; display stays mm:ss.
- Migration: each existing project becomes one Video plus one Collection with the same name, holding its highlights as Moments in the same order. Tags move from JSON strings to the Tag table. A backup is taken first.
- Export format moves to version 2. Version 1 `.highlights.json` files still import (converted on import).
- The read-only share page keeps working, now pointing at collections. No further investment in it.

### Phase 3: Notes
- **B hotkey:** drops a bookmark at the current time and focuses its notes box; the video keeps playing (auto-pause is a setting).
- A bookmark can become a clip by giving it an end time. Added to a reel, a bookmark plays for 30 s by default (editable).
- **Markdown notes** with preview. Typed times such as `12:34` become links that seek the player.
- **Video notes panel:** a notes page per video for summaries and key takeaways, shown beside its moments.
- **Tag suggestions** from existing tags as you type.

### Phase 4: Library and export
- **Library view:** every moment across all videos, filterable by tag, video and date, with notes shown inline.
- **Markdown export** of any video or collection: title and link, video notes, then each moment with a timestamped YouTube link, title, tags and notes.

## Testing

- Unit tests (vitest) for new logic: the migration, backup rotation, timestamp parsing in notes, Markdown export.
- The Phase 2 migration is tested on a **copy** of the real `highlights.db`, never the live file.
- Each phase ends with a hands-on check in the desktop app.

## Deferred

- Spaced repetition / review mode. Decide after a few weeks of using the Library view.
- PDF export of notes.
- Cloud sync and multi-device access.
- AI highlights (the endpoint is still a placeholder).
