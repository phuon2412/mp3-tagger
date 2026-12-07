# MP3 Tag Generator — Project Instructions

These instructions apply to every Copilot chat and agent in this repository.

## What this project is

A web app that can be **deployed** (for example on Vercel). The user picks an MP3, the app identifies the track and proposes ID3 tags (title, artist, album, album artist, year, genre, track number, cover art), the user reviews/edits them, and the tagged file is downloaded.

**Key principle: the MP3 never leaves the user's browser.** The server stores nothing and never receives
the audio file. The browser reads the file, computes an audio fingerprint, and sends only a small JSON
payload (filename, duration, fingerprint string, existing tags) to the server. The server's job is to
fetch metadata (AcoustID, MusicBrainz, Cover Art Archive) and return candidates. The browser
then writes the chosen tags into the file and offers the download.

Why: no upload size limits on serverless hosts, no file storage or cleanup, better privacy, and API keys
stay on the server.

- No database, no file storage, no accounts for the MVP.
- Do not add any server-side handling of the MP3 file.

## Tech stack (do not change without asking)

- Next.js (App Router) + TypeScript (strict), Route Handlers on the server
- shadcn/ui + Tailwind CSS for the UI
- **Browser:** `music-metadata` (read existing tags), Web Audio API `decodeAudioData` (decode),
  a Chromaprint WebAssembly package such as `@unimusic/chromaprint` (fingerprint), `browser-id3-writer` (write tags)
- **Server:** AcoustID, MusicBrainz and Cover Art Archive over HTTP, `zod` (validation)
- Tests: Vitest

## Identification pipeline

Browser:

1. Read existing tags, duration and embedded art.
2. Decode audio and fingerprint (about the first 120 seconds of PCM). If this fails, continue without a fingerprint.

Server (`POST /api/identify`, small JSON only):

3. If a fingerprint exists, look it up on AcoustID, then enrich from MusicBrainz and Cover Art Archive.
4. If there is no fingerprint or no match, return no candidates for manual review. There is no AI fallback.

Browser again:

5. The user reviews and confirms. Then write the tags with `browser-id3-writer` and download the Blob.

## Project structure

```
app/
  page.tsx                     # main UI
  api/identify/route.ts        # JSON in, candidates out (may stream progress)
  api/cover/route.ts           # proxies cover art so the browser avoids CORS issues
components/
  ui/                          # shadcn components (generated)
  ...                          # app components
lib/
  types.ts                     # shared types (single source of truth)
  client/                      # browser only: read-tags, fingerprint, write-tags
  server/                      # server only: acoustid, musicbrainz, rate-limit
docs/
  requirements.md              # owned by BA
  design.md                    # owned by Designer
  api-contract.md              # owned by Back-end
```

Never import `lib/server/*` from client code or `lib/client/*` from server code.

## Environment variables (server only, `.env.local`, never committed)

- `ACOUSTID_API_KEY` — application API key registered at acoustid.org, not a user key
- `MUSICBRAINZ_USER_AGENT` — e.g. `mp3-tagger/0.1 (you@example.com)`
- `TRUST_PROXY` — optional; set to `true` only behind a host that overwrites `X-Forwarded-For`

Never prefix these with `NEXT_PUBLIC_`. Keep `.env.example` in sync without including
real credentials. Provider keys are not collected or stored in the browser.

## Rules

- **Never overwrite the user's original file.** Tagging produces a new downloaded file.
- `browser-id3-writer` writes ID3v2.3 and removes all existing tags, so read the existing tags first and write
  back everything the user did not change (lyrics, comments, existing art) instead of losing it.
- MusicBrainz allows about 1 request/second and requires a User-Agent header. Throttle, and retry politely on 503.
- A deployed app is public: protect the API keys. Validate every request with `zod`, cap the request body size
  (small JSON only), and add basic rate limiting or host-level access protection before sharing the URL.
- Never log or expose API keys or full fingerprints in error output. Commit `.env.example`, never `.env*`.
- All shared types live in `lib/types.ts`. The front-end must not redefine API types.
- Handle and show every error state: no match, rate limited, browser cannot decode the file,
  fingerprint failed, corrupt file.

## Code style

- TypeScript strict, no `any`. Small functions that are easy to test.
- Add or update a JSDoc (`/** ... */`) comment when writing or modifying a function,
  including arrow functions, React components, hooks and event handlers. Briefly explain its
  purpose; use `@param`, `@returns` and `@throws` where applicable to describe meaningful
  behavior, side effects and errors. Keep comments concise and do not duplicate TypeScript types.
- Server Components by default; add `"use client"` only where needed (the main flow is client-side).
- Add shadcn components with `npx shadcn@latest add <component>`; don't hand-write what shadcn provides.
- Keep changes focused. Don't refactor unrelated code.

## Commands

- `npm run dev` · `npm run lint` · `npm run test` · `npm run build`

## Workflow and agents

Custom agents live in `.github/agents/`. Intended order:

1. **ba** → writes `docs/requirements.md`
2. **designer** → reads requirements, writes `docs/design.md`
3. **backend** → reads requirements, writes `docs/api-contract.md`, then implements the API in `app/api` and `lib/server`
4. **frontend** → implements the UI and the browser pipeline (`lib/client`) from `docs/design.md` and `docs/api-contract.md`

Designer and back-end can work in parallel after the BA step. Each agent reads the docs of the previous
steps instead of asking the user to repeat decisions. If something is unclear or conflicting, list it
under "Open questions" in your doc rather than guessing silently.

## Known risk to check first

Browser fingerprinting depends on a Chromaprint WebAssembly package whose API may be poorly documented.
The front-end agent should do a short spike first (decode a real MP3, produce a fingerprint, confirm AcoustID
accepts it). If it does not work, try another package; if none works, allow manual tagging and record it in
`docs/requirements.md` as a limitation.
