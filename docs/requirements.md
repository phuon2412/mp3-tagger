# Design Brief (input for the designer agent)

Written by the project owner. The designer treats this as fixed. Anything marked "Proposed" can be changed
if there is a good reason, and the change must be noted in `docs/design.md` under "Open questions".

## Product in one line

**STRY-001** Pick an MP3, the app identifies the track and suggests ID3 tags (title, artist, album, album artist, year,
genre, track number, cover art). The user reviews and edits them, then downloads the tagged file.
The audio file stays in the browser and is never uploaded.

## Fixed layout requirements

1. **STRY-002 — Light and dark mode**, with a system option (Light / Dark / System). The toggle lives in the header.
   Built on shadcn theme tokens, no flash of the wrong theme on load.
2. **STRY-003 — Sidebar** on the left, collapsible to an icon rail (shadcn `Sidebar`). On mobile it becomes a slide-over sheet opened from a header button.
3. **STRY-004 — Main content** in the middle: a centered column with a sensible max width, which holds the whole tagging flow.
4. **STRY-005 — Header** across the top of the main area: sidebar trigger, page title, theme toggle.

```
+------------------------------------------------------------+
| [≡] Page title                                   [☀/☾]    |  header
+-----------+------------------------------------------------+
| Sidebar   |                                                |
|           |            Main content (centered)             |
| nav items |                                                |
|           |                                                |
| footer    |                                                |
+-----------+------------------------------------------------+
```

## Proposed sidebar content (designer may refine)

- **STRY-006** App name / logo at the top
- **STRY-007 — Tag a file** (the main flow, default page)
- **STRY-008 — History**: recent files tagged in this browser, metadata only (name, title, artist, date). No audio is stored. Kept in the browser (localStorage or IndexedDB), with a "Clear history" action.
- **STRY-009 — About & privacy**: how it works, and that the audio never leaves the browser
- **STRY-010** Footer: theme toggle shortcut or version

## Settings

**STRY-020 — API settings** (`Revoked`)

User-provided provider keys, model settings and AI fallback have been removed.
The operator configures the AcoustID application key and MusicBrainz User-Agent
on the server. No keys are collected or stored in the browser. Previously
saved settings are removed from the current tab on opening the updated app.
When fingerprinting fails or AcoustID finds no match, the user can review and
edit tags manually.

## Main content: the tagging flow

**STRY-011** Choose file (drag and drop or button) → reading → fingerprinting → identifying → review candidates →
edit tags and downloaded filename → download. Old tags and proposed tags must be shown side by side.

**STRY-012** Empty or whitespace-only API fields must not overwrite existing tags, either
when the best candidate is applied or when the user selects another candidate.
No-match and error fallbacks must also preserve existing fields. The user can
still explicitly clear fields in the editor before downloading.

**STRY-013** The review/download step includes an editable downloaded filename field. It
defaults to the original MP3 basename followed by ` - tagged.mp3`. The field
must accept a custom filename, preserve `.mp3` as the file extension, and
prevent an empty or whitespace-only filename. Given an edited name that omits
the extension, the app appends `.mp3`; given a name that already ends in
`.mp3`, it does not append a duplicate extension. The original selected file
is never renamed or modified; renaming applies only to the downloaded copy.

**STRY-014** The user can enter or edit lyrics manually during review. The first existing
lyrics entry is shown initially; clearing it removes the lyrics from the
downloaded copy. Lyrics remain on the device and are not sent for identification.
The lyrics language dropdown writes a three-letter ISO 639-2 code into the ID3
USLT frame with an empty description (for example `eng||`), not into the text.
The existing first non-empty lyrics entry's language is preselected; English is
the default when absent. Other existing language codes remain selectable.

**STRY-015** Embedded or replacement cover art is center-cropped to a square and resized to
640 x 640 pixels locally when saving. Smaller images are upscaled; existing
640 x 640 JPEG/PNG images are kept unchanged. The original file is not modified.

## Constraints

- **STRY-016** shadcn/ui and Tailwind only; use theme tokens (no hard-coded colors)
- **STRY-017** Single user flow: no login, no accounts, no settings sprawl
- **STRY-018** Accessible: keyboard navigation, visible focus, WCAG AA contrast in both themes, `aria-live` for progress and errors
- **STRY-019** Responsive: usable at phone width
