import { describe, expect, it } from "vitest";
import { defaultDownloadName, isValidDownloadName, normalizeDownloadName } from "./download-name";

describe("defaultDownloadName", () => {
  it("uses the original basename with a tagged suffix", () => {
    expect(defaultDownloadName("Artist - Song.mp3")).toBe("Artist - Song - tagged.mp3");
  });

  it("handles an uppercase MP3 extension", () => {
    expect(defaultDownloadName("Unknown Track.MP3")).toBe("Unknown Track - tagged.mp3");
  });
});

describe("normalizeDownloadName", () => {
  it("appends an MP3 extension when missing", () => {
    expect(normalizeDownloadName("  My final mix  ")).toBe("My final mix.mp3");
  });

  it("does not duplicate a lowercase or uppercase MP3 extension", () => {
    expect(normalizeDownloadName("My final mix.mp3")).toBe("My final mix.mp3");
    expect(normalizeDownloadName("My final mix.MP3")).toBe("My final mix.MP3");
  });

  it("rejects empty and whitespace-only names", () => {
    expect(() => normalizeDownloadName("   ")).toThrow("Enter a downloaded filename.");
  });
});

describe("isValidDownloadName", () => {
  it("rejects whitespace-only names", () => {
    expect(isValidDownloadName("")).toBe(false);
    expect(isValidDownloadName("  \n")).toBe(false);
  });

  it("accepts a custom name", () => {
    expect(isValidDownloadName("My mix")).toBe(true);
  });
});
