import { lookupAcoustId } from "../../../lib/server/acoustid";
import { ApiFailure, errorResponse } from "../../../lib/server/errors";
import { enrichRecording } from "../../../lib/server/musicbrainz";
import { checkRateLimit } from "../../../lib/server/rate-limit";
import { identifySchema, readSmallJson } from "../../../lib/server/validation";
import type { IdentifyResponse } from "../../../lib/types";

/** Identifies a track by fingerprint or returns no candidates for manual review. */
export async function POST(request: Request): Promise<Response> {
  try {
    checkRateLimit(request);
    const parsed = identifySchema.safeParse(await readSmallJson(request));
    if (!parsed.success) throw new ApiFailure("INVALID_REQUEST");
    const input = parsed.data;
    const matches = await lookupAcoustId(input);
    const candidates = matches.length ? [await enrichRecording(matches[0])] : [];
    const body: IdentifyResponse = { candidates };
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
