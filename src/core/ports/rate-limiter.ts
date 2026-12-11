export type RateLimitResult = { allowed: boolean; retryAfterSec: number };

export interface RateLimiter {
  /** Counts one hit for `key` in a fixed window of `windowMs`; `allowed` is false once the count passes `limit`. */
  hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  deleteExpired(olderThanMs: number): Promise<void>;
}
