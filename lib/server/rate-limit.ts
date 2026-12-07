import { ApiFailure } from "./errors";

// Best-effort per-instance protection; use a distributed limiter at the host.
const buckets = new Map<string, { count: number; expires: number }>();
const WINDOW_MS = 60_000;

export function checkRateLimit(request: Request, now = Date.now()): void {
  for (const [key, bucket] of buckets) if (bucket.expires <= now) buckets.delete(key);
  const forwarded = process.env.TRUST_PROXY === "true"
    ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 100)
    : undefined;
  const key = forwarded || "shared";
  if (!buckets.has(key) && buckets.size >= 10000) throw new ApiFailure("RATE_LIMITED");
  const bucket = buckets.get(key) ?? { count: 0, expires: now + WINDOW_MS };
  if (bucket.count >= 20) throw new ApiFailure("RATE_LIMITED");
  bucket.count++;
  buckets.set(key, bucket);
}
