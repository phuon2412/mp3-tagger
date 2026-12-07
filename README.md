# Tagger

A browser-first MP3 tag editor built with Next.js, TypeScript, Tailwind, and shadcn/ui.

## Run locally

```bash
npm install
npm run dev -- --experimental-https
```

Open `https://localhost:3000` using a trusted local development certificate.
Set the operator's `ACOUSTID_API_KEY` and `MUSICBRAINZ_USER_AGENT` in
`.env.local` as shown in `.env.example`. When fingerprinting fails or AcoustID
finds no match, review or enter tags manually. There is no AI fallback.

## Privacy and deployment

The browser reads existing tags, attempts a local Chromaprint fingerprint, lets you edit metadata,
and creates a new tagged download without uploading or modifying the source MP3. The AcoustID key
is configured on the server and is not sent to the browser. The app removes legacy user-provided
settings from the current tab's session storage when opened; other tabs must open the updated app
or clear their own session storage.
Configure host-level rate limiting and ensure the host and proxies do not log request bodies or keys.
AcoustID has announced that lookups will also require an AcoustID user key from 1 January 2027;
the additional user-key flow is not yet implemented.

`npm run lint`, `npm run test`, and `npm run build` run the project checks.
