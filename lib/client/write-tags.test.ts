import { afterEach, describe, expect, it, vi } from "vitest";
import { parseBlob } from "music-metadata";
import { emptyTags, readTags } from "./read-tags";
import { writeTags } from "./write-tags";

describe("writeTags", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("writes embedded art from the exact view bytes", async () => {
    const decode = vi.fn().mockResolvedValue({ width: 640, height: 640, close: vi.fn() });
    vi.stubGlobal("createImageBitmap", decode);
    const backing = Uint8Array.from([
      0, 0, 0, 0,
      137, 80, 78, 71, 13, 10, 26, 10,
    ]);
    const result = await writeTags({
      file: new File(["audio"], "sample.mp3"),
      tags: emptyTags,
      existing: {
        tags: emptyTags,
        durationSec: 1,
        comments: [],
        lyrics: [],
        pictures: [
          {
            data: backing.subarray(4),
            mimeType: "image/png",
            description: "Cover",
          },
        ],
      },
    });

    expect(result.type).toBe("audio/mpeg");
    expect(result.size).toBeGreaterThan(0);
    const decodedBlob: Blob = decode.mock.calls[0][0];
    expect(new Uint8Array(await decodedBlob.arrayBuffer())).toEqual(backing.subarray(4));
  });

  it.each([
    { existing: [], edited: "First line\nSecond line", expected: "First line\nSecond line" },
    { existing: ["Old text"], edited: "New text", expected: "New text" },
    { existing: ["Old text"], edited: "", expected: undefined },
    { existing: ["Old text"], edited: undefined, expected: "Old text" },
  ])("saves editable lyrics with existing=$existing and edited=$edited", async ({ existing, edited, expected }) => {
    const result = await writeTags({
      file: new File(["audio"], "sample.mp3"),
      tags: emptyTags,
      existing: { tags: emptyTags, durationSec: 1, comments: [], lyrics: existing, pictures: [] },
      lyrics: edited,
    });
    const metadata = await parseBlob(result);
    expect(metadata.common.lyrics?.[0]?.text).toBe(expected);
  });

  it.each([
    { selected: "vie", existing: "eng", expected: "vie" },
    { selected: undefined, existing: "jpn", expected: "jpn" },
    { selected: undefined, existing: undefined, expected: "eng" },
  ])("round-trips the lyrics language $expected without prefixing the text", async ({ selected, existing, expected }) => {
    const text = "First line\nSecond line";
    const result = await writeTags({
      file: new File(["audio"], "sample.mp3"),
      tags: emptyTags,
      existing: { tags: emptyTags, durationSec: 1, comments: [], lyrics: [text], lyricsLanguage: existing, pictures: [] },
      lyricsLanguage: selected,
    });
    const parsed = await parseBlob(result);
    expect(parsed.common.lyrics?.[0]).toMatchObject({ language: expected, descriptor: "", text });
    const readBack = await readTags(new File([result], "sample.mp3", { type: result.type }));
    expect(readBack.lyricsLanguage).toBe(expected);
    expect(readBack.lyrics).toEqual([text]);
  });

  it("rejects a malformed lyrics language rather than writing an invalid frame", async () => {
    await expect(writeTags({
      file: new File(["audio"], "sample.mp3"),
      tags: emptyTags,
      existing: { tags: emptyTags, durationSec: 1, comments: [], lyrics: [], pictures: [] },
      lyrics: "Sample text",
      lyricsLanguage: "eng||",
    })).rejects.toThrow("three-letter lyrics language code");
  });
});
