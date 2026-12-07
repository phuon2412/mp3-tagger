import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../../app/api/identify/route";
import { GET } from "../../app/api/cover/route";
import { checkRateLimit } from "./rate-limit";
import { readSmallJson } from "./validation";

const recordingId = "7e7b26bb-9bc5-4db4-bae7-6c8c77021582";
const releaseId = "fdf62b1d-d740-4e15-8aa2-38d996d5d489";
const tags = { title: "", artist: "", album: "", albumArtist: "", year: "", genre: "", trackNumber: "" };
const input = { filename: "example.mp3", durationSec: 123, fingerprint: "AQADABCD", existingTags: tags };
let testTime = Date.now();

/** Creates an identification request containing only JSON metadata. */
function request(body: unknown): Request {
  return new Request("https://example.test/api/identify", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
}

beforeEach(() => {
  testTime += 60001;
  vi.spyOn(Date, "now").mockReturnValue(testTime);
  vi.stubEnv("ACOUSTID_API_KEY", "test-server-key");
  vi.stubEnv("MUSICBRAINZ_USER_AGENT", "test/1.0 (test@example.test)");
  vi.stubEnv("TRUST_PROXY", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("identify pipeline", () => {
  it("uses the server key for AcoustID, then enriches with MusicBrainz", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ status: "ok", results: [
        { score: 0.9, recordings: [{ id: recordingId }] },
      ] }))
      .mockResolvedValueOnce(Response.json({
        id: recordingId, title: "Song",
        "artist-credit": [{ name: "Artist", joinphrase: "" }],
        releases: [{ id: releaseId, title: "Album", date: "2001-02-01", "artist-credit": [{ name: "Artist" }] }],
        genres: [{ name: "Rock", count: 4 }],
      }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request(input));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ candidates: [{
      id: recordingId, source: "acoustid", confidence: 0.9,
      tags: { title: "Song", artist: "Artist", album: "Album", albumArtist: "Artist", year: "2001", genre: "Rock", trackNumber: "" },
      coverArt: { releaseId, url: `/api/cover?releaseId=${releaseId}` },
    }] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.acoustid.org/v2/lookup");
    expect(fetchMock.mock.calls[0][1].headers["Acoustid-App-Key"]).toBe("test-server-key");
    expect(fetchMock.mock.calls[0][1].body.toString()).not.toContain("test-server-key");
    expect(fetchMock.mock.calls[1][1].headers["User-Agent"]).toBe("test/1.0 (test@example.test)");
  });

  it("returns no candidates on AcoustID no-match without any fallback request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "ok", results: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request(input));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ candidates: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("allows manual review without a fingerprint or configured key", async () => {
    vi.stubEnv("ACOUSTID_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request({ ...input, fingerprint: undefined }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ candidates: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["", "  ", " test-server-key "])("reports missing or malformed server key without fetching", async (key) => {
    vi.stubEnv("ACOUSTID_API_KEY", key);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request(input));
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("CONFIGURATION_ERROR");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports AcoustID failure without falling back", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request(input));
    expect((await response.json()).error.code).toBe("ACOUSTID_UNAVAILABLE");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports AcoustID rate limits", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
    const response = await POST(request(input));
    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
    expect(response.headers.get("retry-after")).toBe("60");
  });

  it("rejects obsolete settings, malformed, oversized, file-like and non-JSON requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const body of [
      { ...input, settings: { acoustidApiKey: "client-key" } },
      { ...input, file: "audio" },
      { ...input, existingTags: { ...tags, title: "data:audio/mp3;base64,AAA" } },
    ]) {
      expect((await POST(request(body))).status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    const oversized = new Request("https://example.test/api/identify", {
      method: "POST", headers: { "content-type": "application/json" }, body: " ".repeat(32769),
    });
    expect((await POST(oversized)).status).toBe(413);
    const wrongType = new Request("https://example.test/api/identify", { method: "POST", body: "x" });
    expect((await POST(wrongType)).status).toBe(415);
    await expect(readSmallJson(new Request("https://example.test", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{",
    }))).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  });

  it("reports a rejected server key without exposing it", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private key detail", { status: 401 })));
    const response = await POST(request(input));
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(JSON.parse(body).error.code).toBe("ACOUSTID_CONFIGURATION_ERROR");
    expect(body).not.toContain("test-server-key");
    expect(body).not.toContain("private key detail");
    expect(body).not.toContain("Settings");
  });

  it.each([
    [4, "ACOUSTID_CONFIGURATION_ERROR", 503],
    [14, "RATE_LIMITED", 429],
    [21, "ACOUSTID_USER_KEY_REQUIRED", 503],
  ])("maps AcoustID provider error code %i safely", async (code, expectedCode, status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      status: "error", error: { code, message: "private provider detail" },
    })));
    const response = await POST(request(input));
    expect(response.status).toBe(status);
    const body = await response.text();
    expect(JSON.parse(body).error.code).toBe(expectedCode);
    expect(body).not.toContain("private provider detail");
  });
});

describe("cover proxy and protection", () => {
  it("proxies a permitted redirect and validates the query", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://ia800000.archive.org/cover.jpg" } }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request(`https://example.test/api/cover?releaseId=${releaseId}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([1, 2, 3]);
    expect((await GET(new Request(`https://example.test/api/cover?releaseId=${releaseId}&url=https://evil.test`))).status).toBe(400);
  });
  it("blocks external redirects and maps missing art", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://evil.test/" } }))
      .mockResolvedValueOnce(new Response(null, { status: 404 })));
    const url = `https://example.test/api/cover?releaseId=${releaseId}`;
    expect((await GET(new Request(url))).status).toBe(502);
    expect((await GET(new Request(url))).status).toBe(404);
  });
  it("rejects oversized or non-image provider responses", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response("x", { headers: { "content-type": "image/jpeg", "content-length": String(6 * 1024 * 1024) } }))
      .mockResolvedValueOnce(new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } })));
    const url = `https://example.test/api/cover?releaseId=${releaseId}`;
    expect((await GET(new Request(url))).status).toBe(502);
    expect((await GET(new Request(url))).status).toBe(502);
  });
  it("limits requests per trusted client and expires the bucket", () => {
    const req = new Request("https://example.test", { headers: { "x-forwarded-for": "unit-test-client" } });
    for (let n = 0; n < 20; n++) checkRateLimit(req, 100000);
    expect(() => checkRateLimit(req, 100001)).toThrow("Too many requests.");
    expect(() => checkRateLimit(req, 160001)).not.toThrow();
  });
});
