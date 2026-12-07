import { z } from "zod";
import { ApiFailure } from "./errors";

const text = z.string().max(512).refine(
  (value) => !/data\s*:[^,]*;base64\s*,|^\s*(?:SUQz|\/\/u)[A-Za-z0-9+/=]{24,}|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/i.test(value),
);
export const tagsSchema = z.object({
  title: text, artist: text, album: text, albumArtist: text,
  year: text, genre: text, trackNumber: text,
}).strict();
export const identifySchema = z.object({
  filename: text.min(1).max(255),
  durationSec: z.number().finite().positive().max(86400),
  fingerprint: z.string().min(1).max(16000).regex(/^[A-Za-z0-9_-]+$/).optional(),
  existingTags: tagsSchema,
}).strict();
export const releaseIdSchema = z.string().uuid();

export async function readSmallJson(request: Request, limit = 32768): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") throw new ApiFailure("UNSUPPORTED_MEDIA_TYPE");
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > limit)) {
    throw new ApiFailure(Number(length) > limit ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST");
  }
  if (!request.body) throw new ApiFailure("INVALID_REQUEST");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new ApiFailure("PAYLOAD_TOO_LARGE");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch (error) {
    if (error instanceof ApiFailure) throw error;
    throw new ApiFailure("INVALID_REQUEST");
  } finally {
    reader.releaseLock();
  }
}
