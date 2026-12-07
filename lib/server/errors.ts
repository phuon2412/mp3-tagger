import type { ApiErrorCode } from "../types";

const errors: Record<ApiErrorCode, { status: number; message: string }> = {
  INVALID_REQUEST: { status: 400, message: "Invalid request." },
  PAYLOAD_TOO_LARGE: { status: 413, message: "Request body is too large." },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "Expected application/json." },
  RATE_LIMITED: { status: 429, message: "Too many requests. Please try again later." },
  CONFIGURATION_ERROR: { status: 503, message: "Metadata service is not configured." },
  ACOUSTID_UNAVAILABLE: { status: 502, message: "AcoustID is unavailable. Please try again." },
  ACOUSTID_CONFIGURATION_ERROR: { status: 503, message: "The AcoustID application key was rejected. Contact the app operator." },
  ACOUSTID_USER_KEY_REQUIRED: { status: 503, message: "AcoustID requires a user key; this app does not support it yet." },
  MUSICBRAINZ_UNAVAILABLE: { status: 502, message: "MusicBrainz is unavailable. Please try again." },
  COVER_NOT_FOUND: { status: 404, message: "Cover art was not found." },
  COVER_UNAVAILABLE: { status: 502, message: "Cover art is unavailable. Please try again." },
  INTERNAL_ERROR: { status: 500, message: "Identification failed. Please try again." },
};

export class ApiFailure extends Error {
  constructor(public readonly code: ApiErrorCode) {
    super(errors[code].message);
  }
}

export function errorResponse(error: unknown): Response {
  const code = error instanceof ApiFailure ? error.code : "INTERNAL_ERROR";
  const { status, message } = errors[code];
  return Response.json({ error: { code, message } }, {
    status,
    headers: { "Cache-Control": "no-store", ...(code === "RATE_LIMITED" ? { "Retry-After": "60" } : {}) },
  });
}
