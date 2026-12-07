import { z } from "zod";
import type { Candidate } from "../types";
import type { AcoustIdMatch } from "./acoustid";
import { ApiFailure } from "./errors";

const artistCredit = z.array(z.union([
  z.string(),
  z.object({ name: z.string().optional(), joinphrase: z.string().optional(), artist: z.object({ name: z.string() }).optional() }),
])).optional();
const release = z.object({
  id: z.string().uuid(), title: z.string().optional(), date: z.string().optional(),
  "artist-credit": artistCredit,
});
const recording = z.object({
  id: z.string().uuid(), title: z.string(), "artist-credit": artistCredit,
  releases: z.array(release).optional(),
  genres: z.array(z.object({ name: z.string(), count: z.number().optional() })).optional(),
});
type Credit = z.infer<typeof artistCredit>;
function creditName(credit: Credit): string {
  return credit?.map((part) => typeof part === "string" ? part : `${part.name ?? part.artist?.name ?? ""}${part.joinphrase ?? ""}`).join("") ?? "";
}

let nextRequestAt = 0;
let queue: Promise<void> = Promise.resolve();
async function throttle(): Promise<void> {
  const previous = queue;
  let releaseQueue!: () => void;
  queue = new Promise<void>((resolve) => { releaseQueue = resolve; });
  await previous;
  try {
    const wait = Math.max(0, nextRequestAt - Date.now());
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    nextRequestAt = Date.now() + 1000;
  } finally { releaseQueue(); }
}

export async function enrichRecording(match: AcoustIdMatch): Promise<Candidate> {
  const userAgent = process.env.MUSICBRAINZ_USER_AGENT;
  if (!userAgent) throw new ApiFailure("CONFIGURATION_ERROR");
  try {
    const url = `https://musicbrainz.org/ws/2/recording/${encodeURIComponent(match.recordingId)}?inc=releases+artist-credits+genres&fmt=json`;
    let response: Response | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      await throttle();
      response = await fetch(url, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(10000), cache: "no-store" });
      if (response.status !== 503 || attempt === 1) break;
    }
    if (!response?.ok) throw new Error("provider failure");
    const data = recording.parse(await response.json());
    const album = data.releases?.[0];
    const genres = [...(data.genres ?? [])].sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
    return {
      id: data.id, source: "acoustid", confidence: match.confidence,
      tags: {
        title: data.title, artist: creditName(data["artist-credit"]),
        album: album?.title ?? "", albumArtist: creditName(album?.["artist-credit"]),
        year: album?.date?.slice(0, 4) ?? "", genre: genres[0]?.name ?? "",
        trackNumber: "",
      },
      ...(album ? { coverArt: { releaseId: album.id, url: `/api/cover?releaseId=${album.id}` } } : {}),
    };
  } catch {
    throw new ApiFailure("MUSICBRAINZ_UNAVAILABLE");
  }
}
