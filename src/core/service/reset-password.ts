import type { PasswordHasher } from "@/core/ports/password-hasher";
import type { PasswordResetRepository } from "@/core/ports/password-reset-repository";
import type { SessionTokenGenerator } from "@/core/ports/session-token-generator";
import type { ResetPasswordInput } from "@/core/schema/auth";
import { BadRequestError } from "@/core/errors/bad-request.error";

const INVALID_LINK = "This reset link is invalid or has expired.";

export class ResetPassword {
  constructor(
    private resets: PasswordResetRepository,
    private hasher: PasswordHasher,
    private tokens: SessionTokenGenerator
  ) {}

  async execute(input: ResetPasswordInput): Promise<void> {
    const tokenHash = this.tokens.hash(input.token);
    // Check first so a dead link fails fast, before the slow bcrypt hash.
    if ((await this.resets.findValidUserId(tokenHash)) === null) throw new BadRequestError(INVALID_LINK);

    const passwordHash = await this.hasher.hash(input.newPassword);
    if (!(await this.resets.completeReset(tokenHash, passwordHash))) throw new BadRequestError(INVALID_LINK);
  }
}
