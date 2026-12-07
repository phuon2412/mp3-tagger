# MP3 Tag Generator Design

## User flow

1. **Choose file** - The user selects or drops an MP3.
2. **Read locally** - Existing tags, duration, lyrics and embedded art are read in the browser.
3. **Fingerprint locally** - The browser creates a Chromaprint when supported; otherwise the user reviews tags manually.
4. **Identify** - The server receives only lightweight JSON and returns ranked candidates.
5. **Review candidates** - The user compares original and proposed metadata and chooses a candidate.
6. **Edit tags** - The user adjusts tags, lyrics, lyrics language and cover art.
7. **Name and download** - The user reviews the downloaded filename, creates a new tagged MP3 and downloads it.

The original MP3 is never renamed or overwritten. The filename editor changes only the downloaded copy.

**STRY-020 is revoked:** There is no provider-key settings UI or AI fallback.
The operator configures the AcoustID key on the server.

## Screens and layout

The existing header, collapsible sidebar and centered main column remain unchanged. The review and save area uses
stacked cards that become a wider two-column download area on larger screens.

### Empty, selection and progress

```text
+--------------------------------------------------------------+
| Header: menu [page title]                         theme       |
+--------------------------------------------------------------+
| [sidebar] |                                                   |
|            |  [Choose an MP3 drop zone / Choose file]         |
|            |                                                   |
|            |  Read locally -> Fingerprint -> Find -> Review    |
|            |                                                   |
+--------------------------------------------------------------+
```

During reading, fingerprinting and identification, replace the drop zone with a progress card and keep the
selected filename, progress indicator and concise status visible.

### Review and edit

```text
+--------------------------------------------------------------+
| Possible matches                                              |
| [Candidate 1 92%] [Candidate 2 74%] [Candidate 3 41%]         |
+--------------------------------------------------------------+
| Review your tags                                              |
| Track information                                             |
| Field | Original | Proposed                                   |
| Title | old      | [editable]                                 |
| ...                                                          |
+--------------------------------------------------------------+
| Lyrics                                                       |
| Language [English (eng) v]                                    |
| [editable lyrics text area]                                   |
+--------------------------------+-----------------------------+
| Cover art                      | Download                    |
| [preview] [Choose image]       | Your original stays intact  |
|                                | Downloaded filename         |
|                                | [original - tagged.mp3   ] |
|                                | [Download tagged MP3     ] |
+--------------------------------+-----------------------------+
```

The download card is the final save action. Place the downloaded filename field directly above the primary
button so the user confirms the name at the point of download.

## Downloaded filename behavior

### Default

When a file is selected, initialize the downloaded filename from the original basename plus ` - tagged.mp3`.
For example, `Artist - Song.mp3` becomes `Artist - Song - tagged.mp3`.

### Editing and normalization

- Show the full filename in a normal text `Input`, including `.mp3`.
- Trim leading and trailing whitespace before saving.
- If the trimmed value is empty, show an inline required error and disable Download.
- If the entered name ends with `.mp3` case-insensitively, keep the existing `.mp3`.
- If it does not end with `.mp3`, append `.mp3` once.
- Do not remove or replace `.mp3` text earlier in a custom name.
- The normalization result is used as the browser anchor download name.
- Changes to the filename do not set the success phase or modify the selected `File` object.

Example normalization:

| User entry | Download name |
|---|---|
| `My final mix` | `My final mix.mp3` |
| `My final mix.mp3` | `My final mix.mp3` |
| `My final mix.MP3` | `My final mix.MP3` |
| whitespace only | Invalid |

### Feedback

Validation is immediate. For an empty or whitespace-only field:

- add `aria-invalid="true"` and `aria-describedby` pointing to the filename error;
- show `Enter a downloaded filename.` below the field;
- disable the primary download button;
- keep the existing tagged MP3 editor visible.

On blur, trim and normalize the field if the value is valid. Do not append `.mp3` in a way that surprises the
user while typing: keep the typed value unchanged during entry and show `Saved as ...` as helper text once a
valid preview can be generated.

The browser controls whether it can actually preserve characters such as slashes or reserved names. The UI
does not attempt to create a full cross-platform filename policy beyond the requirements.

## shadcn/ui component map

- `Card`, `CardHeader`, `CardTitle`, `CardDescription` and `CardContent`: review sections and download summary.
- `Input`: downloaded filename and tag fields.
- `Button`: choose file, choose cover art, reset, candidate actions and download.
- `Badge`: local/privacy status, candidate source and downloaded status.
- `Progress`: reading and identification progress.
- `Alert` and `AlertTitle`/`AlertDescription`: low confidence, no match, errors and success.
- `Tabs` or compact candidate buttons: candidate selection.
- `Table`-inspired CSS grid: original-versus-proposed tag comparison.
- `Textarea`: lyrics editing.
- `Select`: lyrics language.
- `Skeleton`: loading preview states where useful.
- `Sonner` toast: successful download and recoverable history failures.

## Screen states

### Empty

Show the MP3 drop zone, choose-file button and a concise three-step explanation. Show the browser-only privacy
note. No filename field is shown until a valid MP3 has been selected.

### Dragging

Use a primary-themed border and `dragging` background state. Keep the drop zone keyboard-operable as a button.

### Reading

Show the selected source filename and a 20% progress state. Hide or disable editing until metadata is read.

### Fingerprinting

Show a 48% progress state and status such as `Listening locally`. Failure continues to manual review and shows
that fingerprinting was unavailable.

### Identifying

Show a 76% progress state. Candidate selection is unavailable until a valid response arrives.

### Results

Show ranked candidates, then the original/proposed tag comparison. Initialize the downloaded filename from the
source file and keep it editable throughout review.

### Low confidence

Show an `Alert` warning above the editor. The download remains available, but the copy should contain the
filename and filename validation still applies.

### No match

Show `No matches found` and retain existing tags plus any filename-derived fallback tags. The filename still
defaults from the source file.

### Error

Show an accessible error `Alert` in the editor. Preserve user-entered tags and filename. If tagging fails, the
download button returns to its enabled state and an error toast explains the failure.

### Success

Show `Downloaded` on the primary button and a success `Alert`. The original file remains untouched. The filename
field remains visible and can be edited to trigger a second download. Editing tags or filename should return
the view from success to review while keeping metadata and the generated state available.

## Candidate review UX

Use compact candidate cards or tabs with title, artist, album and confidence. A selected candidate populates
only non-empty proposed fields while preserving original values for blank fields. Confidence uses `Percent`
text and a neutral/primary visual treatment, not red or green alone.

The old and proposed values remain side by side on desktop and `Field / Original / Proposed` collapses to
`Field` plus a small `Original:` line on mobile. Selecting another candidate is not allowed to erase
existing fields with an empty API value.

Cover art is shown as a square preview. The user can keep existing art or choose a replacement. Replacement
art is center-cropped and resized locally to 640 x 640.

## Privacy and download messaging

Keep the visible note in the download card:

> Your original stays untouched. We create a separate tagged download. Audio never leaves this device.

Use the same privacy message in the step explanation and About section. History stores metadata and original
or tagged filenames only; it never stores audio.

Provider credentials are configured only on the server. Audio and lyrics are not sent to the server.
The updated app clears legacy API settings from the current tab's session storage on launch.

## Responsive and accessibility notes

- Stack cards at phone width and use the existing sidebar sheet.
- Preserve visible keyboard focus on candidate controls, filename input and Download.
- Give the filename input a persistent label, not placeholder-only identification.
- Use `aria-invalid`, `aria-describedby` and an `aria-live="polite"` message for filename validation.
- Use `aria-live="polite"` for progress and `role="alert"` for errors.
- Do not communicate validity with color alone.
- Add a text `Saved as {downloadName}` helper after valid normalization.
- Keep the original/proposed table usable by keyboard and screen readers.
- Maintain WCAG AA contrast in both themes with shadcn theme tokens.
- Respect reduced motion and avoid layout shifts when validation appears.
- The filename field and Download are reachable by Tab in document order after the tag and cover controls.

## Visual direction

Use existing shadcn theme tokens, muted surfaces and rounded cards. Keep the primary action in the right-hand
download card on desktop and full width on mobile. Use the same spacing scale as the existing review form,
prefer restrained borders and avoid additional accent colors for filename states. Light, dark and system themes
should work without a flash of the wrong theme.

## Open questions

- Should custom names with no `.mp3` show the appended extension immediately or only in the helper until blur?
- Should names be limited to 255 characters including the extension, and if so, should the input enforce the
  limit or show an error after 255 characters?
- Should Windows or macOS reserved characters be sanitized automatically, left to the browser, or shown as a
  warning? This design does not assume an app-level cross-platform sanitization policy.
