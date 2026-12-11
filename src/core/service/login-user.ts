import type { UserRepository } from "@/core/ports/user-repository";
import type { PasswordHasher } from "@/core/ports/password-hasher";
import type { SessionRepository } from "@/core/ports/session-repository";
import type { SessionTokenGenerator } from "@/core/ports/session-token-generator";
import type { LoginInput } from "@/core/schema/auth";
import type { PublicUser } from "@/core/domain/user";
import { InvalidCredentialsError } from "@/core/errors/auth";
import { SESSION_TTL_MS, REMEMBER_TTL_MS } from "@/core/constants/session";

// A bcrypt hash of a random throwaway password. Comparing against it when the email is unknown
// makes a wrong email take as long as a wrong password, so timing doesn't reveal who has an account.
const DUMMY_HASH = "$2b$12$k71kUO.ptjLTh1QwTlSDL.IuXYyCptAoWqMfOzED2qrVDB0XFwMbe";

export class LoginUser {
  constructor(
    private users: UserRepository,
    private hasher: PasswordHasher,
    private sessions: SessionRepository,
    private tokens: SessionTokenGenerator
  ) { }

  async execute(input: LoginInput): Promise<{
    user: PublicUser;
    token: string;
    expiresAt: Date;
    persistent: boolean;
  }> {
    const user = await this.users.findByEmail(input.email);
    if (!user) {
      await this.hasher.compare(input.password, DUMMY_HASH);
      throw new InvalidCredentialsError();
    }

    const ok = await this.hasher.compare(input.password, user.passwordHash);
    if (!ok) throw new InvalidCredentialsError();

    const persistent = input.remember;
    const ttl = persistent ? REMEMBER_TTL_MS : SESSION_TTL_MS;

    const { token, tokenHash } = this.tokens.generate();
    const expiresAt = new Date(Date.now() + ttl);
    await this.sessions.create({ userId: user.id, tokenHash, expiresAt });

    const { passwordHash: _omit, ...publicUser } = user;
    return { user: publicUser, token, expiresAt, persistent };
  }
}