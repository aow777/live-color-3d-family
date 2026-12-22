import { HttpError } from "./http";

type Bucket = { count: number; since: number };

const buckets = new Map<string, Bucket>();

export function takeRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const row = buckets.get(key);
  if (!row || now - row.since >= windowMs) {
    buckets.set(key, { count: 1, since: now });
    return;
  }
  if (row.count >= limit) throw new HttpError(429, "Too many requests. Wait a few minutes and try again.");
  row.count += 1;
}
