import { afterEach, describe, expect, it, vi } from "vitest";
import { fingerprintAudio } from "./fingerprint";

const state = vi.hoisted(() => ({
  options: undefined as { maxDuration: number } | undefined,
  released: false,
}));

vi.mock("@unimusic/chromaprint", () => ({
  ChromaprintAlgorithm: { Default: 1 },
  processAudioFile: (_buffer: ArrayBuffer, options: { maxDuration: number }) => {
    state.options = options;
    return (async function* () {
      try {
        yield "encoded-fingerprint";
      } finally {
        state.released = true;
      }
    })();
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  state.options = undefined;
  state.released = false;
});

describe("fingerprintAudio", () => {
  it("generates one fingerprint from at most 120 seconds and releases the generator", async () => {
    vi.stubGlobal("window", {});

    const fingerprint = await fingerprintAudio(new File(["audio"], "sample.mp3"));

    expect(fingerprint).toBe("encoded-fingerprint");
    expect(state.options?.maxDuration).toBe(120);
    expect(state.released).toBe(true);
  });

  it("rejects attempts to fingerprint outside the browser", async () => {
    await expect(
      fingerprintAudio(new File(["audio"], "sample.mp3")),
    ).rejects.toThrow("only available in a browser");
  });
});
