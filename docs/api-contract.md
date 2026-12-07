# Metadata API contract

**Breaking revision:** STRY-020 and AI fallback are revoked. Clients must no
longer send provider settings to the server. AcoustID uses the operator's
server-side `ACOUSTID_API_KEY`; MusicBrainz uses `MUSICBRAINZ_USER_AGENT`.
The server receives metadata and a fingerprint, never MP3 bytes, and persists
nothing. Transient per-instance rate counters and throttle state remain in memory.

## POST /api/identify

`Content-Type: application/json`, maximum 32 KiB of UTF-8 request bytes. A
single JSON response is returned; the request contains no API keys.

```ts
interface TagValues {
  title: string; artist: string; album: string; albumArtist: string;
  year: string; genre: string; trackNumber: string;
}
interface IdentifyRequest {
  filename: string; durationSec: number; fingerprint?: string;
  existingTags: TagValues;
}
interface Candidate {
  id: string; tags: TagValues; confidence: number; source: "acoustid";
  coverArt?: { releaseId: string; url: string };
}
interface IdentifyResponse { candidates: Candidate[] }
interface ApiError { error: { code: ApiErrorCode; message: string } }
```

Filename is 1–255 characters; duration is finite, greater than zero and at
most 86,400 seconds. Fingerprint, when present, is a 1–16,000 character
encoded Chromaprint string (`A-Z`, `a-z`, `0-9`, `_`, `-`). Tags are required
strings, each at most 512 characters (empty allowed). Extra properties,
audio blobs, data URLs and file-like payloads are rejected. `existingTags`
contains no embedded pictures, lyrics or audio.

With a fingerprint, look it up on AcoustID using the operator's application
key, then enrich the best recording using MusicBrainz and a Cover Art Archive
reference. A missing fingerprint or a genuine no-match returns
`200 {"candidates":[]}` for manual review; provider or configuration failures
remain errors. No AI or filename-based external fallback is called.

Candidates are ranked descending by confidence, between 0 and 1, with all tag
fields present (unknown values are empty strings). IDs are stable where
provider IDs are available. An AcoustID score is not a guarantee of correct
release. `coverArt`, when available, references a MusicBrainz release and a
relative `/api/cover?releaseId=<uuid>` URL; existence is confirmed when fetched.
At most one recording is enriched per request. The first release is provisional
and track number is left blank.

## GET /api/cover?releaseId=<MusicBrainz UUID>

Only a UUID release ID is accepted, with no other parameters. Proxies the
Cover Art Archive front image using a fixed provider URL (no user-supplied URL);
returns image bytes with a validated JPEG/PNG/WebP content type. Redirects are
restricted to HTTPS `archive.org`/`*.archive.org` and `coverartarchive.org`,
with bounded bytes and no cookies. An absent cover returns the JSON error below.

## Errors

Errors use `{ "error": { "code": "...", "message": "..." } }`; messages are
safe for display and never contain provider responses, fingerprints, or keys.

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `INVALID_REQUEST` | Invalid request. |
| 413 | `PAYLOAD_TOO_LARGE` | Request body is too large. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Expected application/json. |
| 429 | `RATE_LIMITED` | Too many requests; includes AcoustID rate limits. |
| 503 | `CONFIGURATION_ERROR` | Required server configuration is missing. |
| 502 | `ACOUSTID_UNAVAILABLE` | AcoustID is unavailable. |
| 503 | `ACOUSTID_CONFIGURATION_ERROR` | The operator's AcoustID application key was rejected. |
| 503 | `ACOUSTID_USER_KEY_REQUIRED` | AcoustID requires an unsupported user key. |
| 502 | `MUSICBRAINZ_UNAVAILABLE` | MusicBrainz is unavailable. |
| 404 | `COVER_NOT_FOUND` | Cover art was not found. |
| 502 | `COVER_UNAVAILABLE` | Cover art is unavailable. |
| 500 | `INTERNAL_ERROR` | Identification failed. |

Missing `ACOUSTID_API_KEY` when a fingerprint needs lookup, or
`MUSICBRAINZ_USER_AGENT` when enrichment is needed, yields
`CONFIGURATION_ERROR`. Browser decode and fingerprint errors remain client
states and allow manual review.

## Deployment

Configure `ACOUSTID_API_KEY` and a descriptive `MUSICBRAINZ_USER_AGENT` with
contact information on the server. Neither is sent to browsers. Per-instance
rate limits and MusicBrainz throttling are best effort; serverless instances do
not coordinate. Configure host-level rate limiting and ensure the host and
proxies do not log credentials or request bodies. Set `TRUST_PROXY=true` only
when the host overwrites untrusted forwarding headers.

AcoustID states that lookups require an additional user key starting
1 January 2027; that flow is not implemented. Fingerprinting has not been
verified against live AcoustID. The front end currently ignores `coverArt`.
