import { ApiFailure } from "./errors";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
function allowed(url: URL): boolean {
  return url.protocol === "https:" && !url.username && !url.password && !url.port &&
    (url.hostname === "coverartarchive.org" || url.hostname === "archive.org" || url.hostname.endsWith(".archive.org"));
}

export async function fetchCover(releaseId: string): Promise<Response> {
  let url = new URL(`https://coverartarchive.org/release/${releaseId}/front`);
  try {
    let response: Response | undefined;
    for (let redirects = 0; redirects <= 3; redirects++) {
      if (!allowed(url)) throw new Error("invalid redirect");
      response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10000), cache: "no-store" });
      if (response.status < 300 || response.status >= 400) break;
      const location = response.headers.get("location");
      if (!location || redirects === 3) throw new Error("invalid redirect");
      url = new URL(location, url);
    }
    if (!response) throw new Error("no response");
    if (response.status === 404) throw new ApiFailure("COVER_NOT_FOUND");
    if (!response.ok) throw new Error("provider failure");
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (!type || !["image/jpeg", "image/png", "image/webp"].includes(type)) throw new Error("invalid image");
    const length = response.headers.get("content-length");
    if (length && Number(length) > MAX_IMAGE_BYTES) throw new Error("image too large");
    if (!response.body) throw new Error("no image");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_IMAGE_BYTES) { await reader.cancel(); throw new Error("image too large"); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return new Response(bytes, { headers: {
      "Content-Type": type, "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if (error instanceof ApiFailure) throw error;
    throw new ApiFailure("COVER_UNAVAILABLE");
  }
}
