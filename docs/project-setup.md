# Project Setup (for the frontend agent)

Run this once, before building any UI. Goal: a running Next.js app with shadcn/ui, Lucide icons,
and working light/dark mode, with the folder layout from `.github/copilot-instructions.md`.

Use `npm` unless the repo already has another lockfile. Work from the repository root, which already
contains `.github/` and `docs/`. Don't delete or overwrite them.

## 1. Prerequisites
- A current Node.js LTS (the Next.js docs list the minimum version) and npm
- Run `node -v` and `npm -v` and note the versions

## 2. Create the Next.js project in the repo root
```bash
npx create-next-app@latest .
```
Choose these options (the defaults are fine):
- TypeScript: **Yes**
- ESLint: **Yes**
- Tailwind CSS: **Yes**
- `src/` directory: **No** (the project layout uses `app/`, `components/`, `lib/` at the root)
- App Router: **Yes**
- Import alias: **`@/*`**
- React Compiler: **No**

If the command refuses because the folder is not empty, create the app in a temporary folder
(`npx create-next-app@latest tmp-app`), move its contents into the repo root, and don't touch `.github/` or `docs/`.

## 3. Initialize shadcn/ui
```bash
npx shadcn@latest init
```
Follow the prompts. Choose:
- **Icon library: Lucide** (if asked)
- CSS variables for theming: **Yes**
- A neutral base color (can be changed later)

This creates `components.json`, `lib/utils.ts` and the theme tokens in `app/globals.css`.

## 4. Lucide icons
shadcn uses `lucide-react`. Check `package.json`; if it is missing, run:
```bash
npm install lucide-react
```
Rules:
- Use **only** `lucide-react` for icons. Don't add other icon libraries.
- Import named icons: `import { Music, Upload, Sun, Moon } from "lucide-react"`.
- Give icon-only buttons an `aria-label`. Decorative icons get `aria-hidden="true"`.

## 5. Light / dark / system mode
Follow the shadcn dark mode guide for Next.js (https://ui.shadcn.com/docs/dark-mode/next).
```bash
npm install next-themes
```
1. Create `components/theme-provider.tsx`: a `"use client"` component that wraps `ThemeProvider` from `next-themes` and passes props through.
2. In `app/layout.tsx`: add `suppressHydrationWarning` to `<html>`, and wrap `{children}` in `<ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>`.
3. Create the mode toggle (Light / Dark / System) as a `DropdownMenu` with a Sun and Moon icon from Lucide. Use the "View Code" example on the shadcn page as the base. Add the shadcn components it needs (`dropdown-menu`, `button`).

## 6. Add the shadcn components
Check `docs/design.md` for the component map. If it doesn't exist yet, start with the app shell:
```bash
npx shadcn@latest add sidebar button dropdown-menu separator sheet tooltip
```
Add the rest as the design needs them (for example `card`, `progress`, `badge`, `alert`, `input`, `select`, `tabs`, `table`, `dialog`, `skeleton`, `sonner`, `form`). Don't hand-write what shadcn provides.

## 7. Create the folder skeleton
```
components/
  app-sidebar.tsx
  theme-provider.tsx
  mode-toggle.tsx
lib/
  types.ts
  client/        # browser only
  server/        # server only
```
Add a short comment in `lib/types.ts` saying it is the single source of truth for shared types.
Don't import `lib/server/*` from client code, or `lib/client/*` from server code.

## 8. Install the browser-side libraries
```bash
npm install music-metadata browser-id3-writer zod
npm install @unimusic/chromaprint
npm install -D vitest
```
Fingerprinting (`@unimusic/chromaprint`) is unproven. Don't build on it until the spike in
`.github/agents/frontend.agent.md` passes. If fingerprinting is unavailable, the
user can review or enter tags manually.

## 9. Environment and git hygiene
- Create `.env.example` listing `ACOUSTID_API_KEY`, `MUSICBRAINZ_USER_AGENT`, and optional `TRUST_PROXY` with empty values
- Confirm `.gitignore` ignores `.env*` but keeps `.env.example`
- Never prefix these variables with `NEXT_PUBLIC_`

## 10. Verify
Run each and fix any errors before reporting done:
- `npm run dev` starts, and the home page loads at http://localhost:3000
- `npm run lint` passes
- `npm run build` succeeds
- The theme toggle switches Light, Dark and System, and survives a page reload with no flash of the wrong theme
- A shadcn `Button` renders with a Lucide icon in both themes

## Definition of done
- App runs, lints and builds
- shadcn initialized, `lucide-react` installed, `next-themes` wired up
- Folder skeleton in place, `.env.example` committed
- A short note in your reply listing the exact versions installed and any option that differed from this file
