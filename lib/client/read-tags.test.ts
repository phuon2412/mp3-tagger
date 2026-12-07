import { describe, expect, it } from "vitest";
import { emptyTags, inferTagsFromFilename, mergeSuggestedTags } from "./read-tags";

describe("mergeSuggestedTags", () => {
  it("preserves every existing field when the API returns blank suggestions", () => {
    const existing = {
      title: "Original title", artist: "Original artist", album: "Original album",
      albumArtist: "Original album artist", year: "2001", genre: "Rock", trackNumber: "3/12",
    };
    expect(mergeSuggestedTags(existing, emptyTags)).toEqual(existing);
    expect(mergeSuggestedTags(existing, { ...emptyTags, title: " \t\n", year: "  " })).toEqual(existing);
  });

  it("applies populated suggestions while preserving unknown fields and both inputs", () => {
    const existing = { ...emptyTags, title: "Old title", artist: "Existing artist", year: "2001" };
    const suggested = { ...emptyTags, title: "New title", genre: "Pop" };
    expect(mergeSuggestedTags(existing, suggested)).toEqual({
      ...existing, title: "New title", genre: "Pop",
    });
    expect(existing.title).toBe("Old title");
    expect(suggested.artist).toBe("");
  });

  it("keeps album-only metadata when falling back to filename inference", () => {
    const existing = { ...emptyTags, album: "Existing album", trackNumber: "4" };
    expect(mergeSuggestedTags(inferTagsFromFilename("Artist - Song.mp3"), existing)).toEqual({
      ...existing, title: "Song", artist: "Artist",
    });
  });
});

describe("inferTagsFromFilename", () => {
  it("uses the first artist-title separator", () => {
    expect(inferTagsFromFilename("The Artist - A Song - (Live).mp3")).toMatchObject({
      artist: "The Artist",
      title: "A Song - (Live)",
    });
  });

  it("uses the full filename as title when no separator is present", () => {
    expect(inferTagsFromFilename("Unknown Track.mp3")).toMatchObject({
      artist: "",
      title: "Unknown Track",
    });
  });
});
