import type { PrismaClient } from "@/generated/prisma/client";
import type { RateLimiter } from "@/core/ports/rate-limiter";

// One atomic statement per hit, so instances that share the database also share the counters.
// Times are passed from here (UTC) rather than using now(), to match how Prisma stores timestamps.
export class PrismaRateLimiter implements RateLimiter {
  constructor(private prisma: PrismaClient) {}

  async hit(key: string, limit: number, windowMs: number) {
    const now = new Date();
    const windowEnd = new Date(now.getTime() - windowMs);
    const rows = await this.prisma.$queryRaw<{ count: number; window_start: Date }[]>`
      INSERT INTO "rate_limits" ("key", "count", "window_start")
      VALUES (${key}, 1, ${now}::timestamp)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "rate_limits"."window_start" <= ${windowEnd}::timestamp
                       THEN 1 ELSE "rate_limits"."count" + 1 END,
        "window_start" = CASE WHEN "rate_limits"."window_start" <= ${windowEnd}::timestamp
                              THEN ${now}::timestamp ELSE "rate_limits"."window_start" END
      RETURNING "count", "window_start"`;

    const { count, window_start } = rows[0];
    const resetsAt = new Date(window_start).getTime() + windowMs;
    return {
      allowed: Number(count) <= limit,
      retryAfterSec: Math.max(1, Math.ceil((resetsAt - now.getTime()) / 1000)),
    };
  }

  async deleteExpired(olderThanMs: number) {
    await this.prisma.rateLimit.deleteMany({
      where: { window_start: { lte: new Date(Date.now() - olderThanMs) } },
    });
  }
}
