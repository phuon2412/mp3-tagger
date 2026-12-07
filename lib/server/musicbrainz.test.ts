import { afterEach, describe, expect, it, vi } from "vitest";
import { enrichRecording } from "./musicbrainz";

const recordingId = "7e7b26bb-9bc5-4db4-bae7-6c8c77021582";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("MusicBrainz", () => {
  it("throttles and politely retries a 503 once", async () => {
    vi.stubEnv("MUSICBRAINZ_USER_AGENT", "test/1 (test@example.test)");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ id: recordingId, title: "Song" }));
    vi.stubGlobal("fetch", fetchMock);
    const start = Date.now();
    const result = await enrichRecording({ recordingId, confidence: 0.9 });
    expect(Date.now() - start).toBeGreaterThanOrEqual(900);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].headers["User-Agent"]).toBe("test/1 (test@example.test)");
    expect(result.tags.title).toBe("Song");
  });

  it("reports missing configuration without contacting the provider", async () => {
    vi.stubEnv("MUSICBRAINZ_USER_AGENT", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(enrichRecording({ recordingId, confidence: 0.9 })).rejects.toMatchObject({ code: "CONFIGURATION_ERROR" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
