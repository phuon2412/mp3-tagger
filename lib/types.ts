// The single source of truth for shared application types.
export interface TagValues {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  year: string;
  genre: string;
  trackNumber: string;
}

export interface EmbeddedPicture {
  data: Uint8Array;
  mimeType: string;
  description: string;
}

export interface ExistingMetadata {
  tags: TagValues;
  durationSec: number;
  comments: string[];
  lyrics: string[];
  lyricsLanguage?: string;
  pictures: EmbeddedPicture[];
}

export interface IdentifyRequest {
  filename: string;
  durationSec: number;
  fingerprint?: string;
  existingTags: TagValues;
}

export interface Candidate {
  id: string;
  tags: TagValues;
  confidence: number;
  source: "acoustid";
  coverArt?: {
    releaseId: string;
    url: string;
  };
}

export interface IdentifyResponse {
  candidates: Candidate[];
}

export type ApiErrorCode =
  | "INVALID_REQUEST"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "RATE_LIMITED"
  | "CONFIGURATION_ERROR"
  | "ACOUSTID_UNAVAILABLE"
  | "ACOUSTID_CONFIGURATION_ERROR"
  | "ACOUSTID_USER_KEY_REQUIRED"
  | "MUSICBRAINZ_UNAVAILABLE"
  | "COVER_NOT_FOUND"
  | "COVER_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ApiError {
  error: { code: ApiErrorCode; message: string };
}

export interface HistoryEntry {
  id: string;
  filename: string;
  tags: TagValues;
  taggedAt: string;
}

export type FlowPhase =
  | "empty"
  | "reading"
  | "fingerprinting"
  | "identifying"
  | "results"
  | "low-confidence"
  | "no-match"
  | "error"
  | "success";
