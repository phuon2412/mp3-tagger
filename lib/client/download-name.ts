"use client";

/**
 * Creates the initial downloaded filename from the selected MP3's basename.
 * @param originalName - Name of the source MP3 file.
 * @returns A tagged `.mp3` filename for the downloaded copy.
 */
export function defaultDownloadName(originalName: string): string {
  const basename = originalName.replace(/\.mp3$/i, "").trim();
  return `${basename || "track"} - tagged.mp3`;
}

/**
 * Normalizes an edited downloaded filename and adds the MP3 extension once.
 * @param value - User-entered downloaded filename.
 * @returns The trimmed filename with `.mp3` appended when missing.
 * @throws {Error} When the value is empty or whitespace-only.
 */
export function normalizeDownloadName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("Enter a downloaded filename.");
  return /\.mp3$/i.test(trimmed) ? trimmed : `${trimmed}.mp3`;
}

/**
 * Checks whether a downloaded filename is usable.
 * @param value - User-entered downloaded filename.
 * @returns Whether the value contains a non-empty filename.
 */
export function isValidDownloadName(value: string): boolean {
  return value.trim().length > 0;
}
