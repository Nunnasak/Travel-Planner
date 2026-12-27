import { TooManyRequestsError } from "@/core/errors/too-many-requests.error";
import { rateLimiter } from "@/infrastructure/container";

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

// Vercel and most proxies put the real client first in x-forwarded-for.
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Throws TooManyRequestsError once `key` has been hit more than `max` times in the window.
 * If the database is down the request is let through: an outage shouldn't lock everyone out.
 */
export async function enforceLimit(key: string, max: number, windowMs: number): Promise<void> {
  let result;
  try {
    result = await rateLimiter.hit(key, max, windowMs);
  } catch (error) {
    console.error("Rate limiter failed", error);
    return;
  }
  if (!result.allowed) throw new TooManyRequestsError(result.retryAfterSec);
}
