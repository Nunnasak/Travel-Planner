import type { SessionRepository } from "@/core/ports/session-repository";
import type { PasswordResetRepository } from "@/core/ports/password-reset-repository";
import type { RateLimiter } from "@/core/ports/rate-limiter";

// Longest rate-limit window in use; rows older than this can't affect any limit.
const RATE_LIMIT_RETENTION_MS = 1000 * 60 * 60 * 24;

export class CleanupSessions {
  constructor(
    private sessions: SessionRepository,
    private resets: PasswordResetRepository,
    private rateLimiter: RateLimiter
  ) {}

  async execute(): Promise<void> {
    await this.sessions.deleteExpired();
    await this.resets.deleteExpired();
    await this.rateLimiter.deleteExpired(RATE_LIMIT_RETENTION_MS);
  }
}
