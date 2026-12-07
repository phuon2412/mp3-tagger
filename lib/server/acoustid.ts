import { z } from "zod";
import { ApiFailure } from "./errors";
import type { IdentifyRequest } from "../types";

const responseSchema = z.object({
  status: z.literal("ok"),
  results: z.array(z.object({
    score: z.number().min(0).max(1),
    recordings: z.array(z.object({ id: z.string().uuid() })).optional(),
  })).optional(),
});
const providerErrorSchema = z.object({
  status: z.literal("error"),
  error: z.object({ code: z.number() }),
});
export interface AcoustIdMatch { recordingId: string; confidence: number }

/** Looks up a fingerprint using the server's AcoustID application key. */
export async function lookupAcoustId(input: IdentifyRequest): Promise<AcoustIdMatch[]> {
  if (!input.fingerprint) return [];
  const key = process.env.ACOUSTID_API_KEY;
  if (!key || key !== key.trim()) throw new ApiFailure("CONFIGURATION_ERROR");
  try {
    const body = new URLSearchParams({
      duration: String(Math.max(1, Math.round(input.durationSec))),
      fingerprint: input.fingerprint, meta: "recordings",
    });
    const response = await fetch("https://api.acoustid.org/v2/lookup", {
      method: "POST",
      headers: { "Acoustid-App-Key": key },
      body,
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (response.status === 429) throw new ApiFailure("RATE_LIMITED");
    if (response.status === 401 || response.status === 403) throw new ApiFailure("ACOUSTID_CONFIGURATION_ERROR");
    const bodyData: unknown = await response.json();
    const providerError = providerErrorSchema.safeParse(bodyData);
    if (providerError.success) {
      if (providerError.data.error.code === 4) throw new ApiFailure("ACOUSTID_CONFIGURATION_ERROR");
      if (providerError.data.error.code === 14) throw new ApiFailure("RATE_LIMITED");
      if (providerError.data.error.code === 21) throw new ApiFailure("ACOUSTID_USER_KEY_REQUIRED");
      throw new ApiFailure("ACOUSTID_UNAVAILABLE");
    }
    if (!response.ok) throw new Error("provider failure");
    const data = responseSchema.parse(bodyData);
    const matches = new Map<string, number>();
    for (const result of data.results ?? []) for (const recording of result.recordings ?? []) {
      matches.set(recording.id, Math.max(matches.get(recording.id) ?? 0, result.score));
    }
    return [...matches].map(([recordingId, confidence]) => ({ recordingId, confidence }))
      .sort((a, b) => b.confidence - a.confidence);
  } catch (error) {
    if (error instanceof ApiFailure) throw error;
    throw new ApiFailure("ACOUSTID_UNAVAILABLE");
  }
}
