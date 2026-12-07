"use client";

import { parseBlob } from "music-metadata";
import type { ExistingMetadata, TagValues } from "@/lib/types";

export const emptyTags: TagValues = {
  title: "",
  artist: "",
  album: "",
  albumArtist: "",
  year: "",
  genre: "",
  trackNumber: "",
};

/**
 * Applies suggestions without letting empty or whitespace-only fields erase existing tags.
 * @returns A new tag set; non-empty suggestions take precedence without modifying either input.
 */
export function mergeSuggestedTags(existing: TagValues, suggested: TagValues): TagValues {
  const merged = { ...existing };
  let field: keyof TagValues;
  for (field in suggested) {
    if (suggested[field].trim()) merged[field] = suggested[field];
  }
  return merged;
}

export async function readTags(file: File): Promise<ExistingMetadata> {
  const metadata = await parseBlob(file, { duration: true });
  const common = metadata.common;
  const trackNumber = common.trackNumber
    ? `${common.trackNumber}${common.trackTotal ? `/${common.trackTotal}` : ""}`
    : "";

  return {
    tags: {
      title: common.title ?? "",
      artist: common.artist ?? common.artists?.join(", ") ?? "",
      album: common.album ?? "",
      albumArtist: common.albumArtist ?? common.albumArtists?.join(", ") ?? "",
      year: common.year?.toString() ?? "",
      genre: common.genres?.join(", ") ?? "",
      trackNumber,
    },
    durationSec: metadata.format.duration ?? 0,
    comments: (common.comments ?? [])
      .map((comment) => comment.text ?? "")
      .filter(Boolean),
    lyrics: (common.lyrics ?? [])
      .map((lyric) => lyric.text ?? "")
      .filter(Boolean),
    lyricsLanguage: common.lyrics?.find((lyric) => lyric.text)?.language?.toLowerCase() || "eng",
    pictures: (common.picture ?? []).map((picture) => ({
      data: picture.data,
      mimeType: picture.format,
      description: picture.description ?? "",
    })),
  };
}

export function inferTagsFromFilename(filename: string): TagValues {
  const name = filename.replace(/\.mp3$/i, "").trim();
  const [artist, ...titleParts] = name.split(/\s+-\s+/);

  if (!titleParts.length) {
    return { ...emptyTags, title: name };
  }

  return {
    ...emptyTags,
    artist: artist.trim(),
    title: titleParts.join(" - ").trim(),
  };
}
