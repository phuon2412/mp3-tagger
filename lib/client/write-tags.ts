"use client";

import { ID3Writer } from "browser-id3-writer";
import type { ExistingMetadata, TagValues } from "@/lib/types";
import { prepareCover } from "./prepare-cover";

export interface WriteTagsOptions {
  file: File;
  tags: TagValues;
  existing: ExistingMetadata;
  lyrics?: string;
  lyricsLanguage?: string;
  replacementCover?: File;
}

export async function writeTags({
  file,
  tags,
  existing,
  lyrics: editedLyrics,
  lyricsLanguage,
  replacementCover,
}: WriteTagsOptions): Promise<Blob> {
  const writer = new ID3Writer(await file.arrayBuffer());

  if (tags.title) writer.setFrame("TIT2", tags.title);
  if (tags.artist) writer.setFrame("TPE1", [tags.artist]);
  if (tags.album) writer.setFrame("TALB", tags.album);
  if (tags.albumArtist) writer.setFrame("TPE2", tags.albumArtist);

  const year = Number.parseInt(tags.year, 10);
  if (Number.isInteger(year) && year >= 1000 && year <= 9999) {
    writer.setFrame("TYER", year);
  }
  if (tags.genre) writer.setFrame("TCON", [tags.genre]);
  if (tags.trackNumber) writer.setFrame("TRCK", tags.trackNumber);

  const comment = existing.comments[0];
  if (comment) {
    writer.setFrame("COMM", { language: "eng", description: "", text: comment });
  }
  const lyrics = editedLyrics ?? existing.lyrics[0];
  if (lyrics) {
    const language = lyricsLanguage ?? existing.lyricsLanguage ?? "eng";
    if (!/^[a-z]{3}$/.test(language)) {
      throw new Error("Choose a valid three-letter lyrics language code.");
    }
    writer.setFrame("USLT", { language, description: "", lyrics });
  }

  const cover = replacementCover
    ? {
        data: await replacementCover.arrayBuffer(),
        mimeType: replacementCover.type,
        description: replacementCover.name,
      }
    : existing.pictures[0];
  if (cover) {
    const coverData =
      cover.data instanceof ArrayBuffer
        ? cover.data
        : Uint8Array.from(cover.data).buffer;
    writer.setFrame("APIC", {
      type: 3 as import("browser-id3-writer").ImageType,
      data: await prepareCover(new Blob([coverData], { type: cover.mimeType })),
      description: cover.description,
    });
  }

  writer.addTag();
  return writer.getBlob();
}
