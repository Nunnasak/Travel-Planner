import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { InvalidCredentialsError } from "@/core/errors/auth";
import type { EmailMessage, EmailSender } from "@/core/ports/email-sender";
import { LoginUser } from "@/core/service/login-user";
import { RequestPasswordReset } from "@/core/service/request-password-reset";
import { ResetPassword } from "@/core/service/reset-password";
import { BcryptPasswordHasher } from "@/infrastructure/factories/password-hasher";
import { CryptoSessionTokenGenerator } from "@/infrastructure/factories/session-token-generator";
import { PrismaPasswordResetRepository } from "@/infrastructure/repositories/prisma-password-reset-repository";
import { PrismaRateLimiter } from "@/infrastructure/repositories/prisma-rate-limiter";
import { PrismaSessionRepository } from "@/infrastructure/repositories/prisma-session-repository";
import { PrismaUserRepository } from "@/infrastructure/repositories/prisma-user-repository";
import { createTestPrisma, resetDb } from "../helpers/testDb";

const prisma = createTestPrisma();
const users = new PrismaUserRepository(prisma);
const sessions = new PrismaSessionRepository(prisma);
const resets = new PrismaPasswordResetRepository(prisma);
const hasher = new BcryptPasswordHasher();
const tokens = new CryptoSessionTokenGenerator();
const limiter = new PrismaRateLimiter(prisma);

class FakeEmailSender implements EmailSender {
  sent: EmailMessage[] = [];
  async send(message: EmailMessage) {
    this.sent.push(message);
  }
}

let email: FakeEmailSender;
let requestReset: RequestPasswordReset;
const resetPassword = new ResetPassword(resets, hasher, tokens);
const login = new LoginUser(users, hasher, sessions, tokens);
let userId: number;

const EMAIL = "traveller@example.test";
const OLD_PASSWORD = "old-password-1";
const NEW_PASSWORD = "new-password-2";

function tokenFrom(message: EmailMessage) {
  const match = message.text.match(/token=([0-9a-f]{64})/);
  if (!match) throw new Error("No reset link in the email");
  return match[1];
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await resetDb(prisma);
  email = new FakeEmailSender();
  requestReset = new RequestPasswordReset(users, resets, tokens, email, (t) => `https://app.test/reset-password?token=${t}`);
  const user = await prisma.user.create({
    data: { username: "Traveller", email: EMAIL, password_hash: await hasher.hash(OLD_PASSWORD) },
  });
  userId = user.user_id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("PrismaRateLimiter", () => {
  it("allows up to the limit, then blocks", async () => {
    for (let i = 0; i < 3; i++) {
      expect((await limiter.hit("test:key", 3, 60_000)).allowed).toBe(true);
    }
    const blocked = await limiter.hit("test:key", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(blocked.retryAfterSec).toBeLessThanOrEqual(60);
  });

  it("keeps separate counts per key", async () => {
    await limiter.hit("test:a", 1, 60_000);
    expect((await limiter.hit("test:a", 1, 60_000)).allowed).toBe(false);
    expect((await limiter.hit("test:b", 1, 60_000)).allowed).toBe(true);
  });

  it("starts a new window once the old one has passed", async () => {
    await prisma.rateLimit.create({
      data: { key: "test:old", count: 99, window_start: new Date(Date.now() - 120_000) },
    });
    expect((await limiter.hit("test:old", 3, 60_000)).allowed).toBe(true);
    const row = await prisma.rateLimit.findUniqueOrThrow({ where: { key: "test:old" } });
    expect(row.count).toBe(1);
  });

  it("deletes windows older than the retention period", async () => {
    await prisma.rateLimit.create({ data: { key: "test:stale", count: 1, window_start: new Date(Date.now() - 120_000) } });
    await limiter.hit("test:fresh", 3, 60_000);
    await limiter.deleteExpired(60_000);
    expect(await prisma.rateLimit.findMany({ select: { key: true } })).toEqual([{ key: "test:fresh" }]);
  });
});

describe("RequestPasswordReset", () => {
  it("stores one hashed token and emails a link with the raw token", async () => {
    await requestReset.execute(EMAIL);

    expect(email.sent).toHaveLength(1);
    expect(email.sent[0].to).toBe(EMAIL);
    const token = tokenFrom(email.sent[0]);
    const rows = await prisma.passwordResetToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(tokens.hash(token));
    expect(rows[0].token_hash).not.toBe(token);
  });

  it("replaces an earlier token, so only the newest link works", async () => {
    await requestReset.execute(EMAIL);
    await requestReset.execute(EMAIL);
    expect(await prisma.passwordResetToken.count()).toBe(1);
    await expect(
      resetPassword.execute({ token: tokenFrom(email.sent[0]), newPassword: NEW_PASSWORD }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("does nothing for an email without an account", async () => {
    await requestReset.execute("nobody@example.test");
    expect(email.sent).toHaveLength(0);
    expect(await prisma.passwordResetToken.count()).toBe(0);
  });

  it("escapes the username in the HTML email", async () => {
    await prisma.user.update({ where: { user_id: userId }, data: { username: "<b>x</b>" } });
    await requestReset.execute(EMAIL);
    expect(email.sent[0].html).not.toContain("<b>x</b>");
  });
});

describe("ResetPassword", () => {
  async function requestToken() {
    await requestReset.execute(EMAIL);
    return tokenFrom(email.sent.at(-1)!);
  }

  it("sets the new password, ends every session and uses up the link", async () => {
    await login.execute({ email: EMAIL, password: OLD_PASSWORD, remember: false });
    await login.execute({ email: EMAIL, password: OLD_PASSWORD, remember: true });
    const token = await requestToken();

    await resetPassword.execute({ token, newPassword: NEW_PASSWORD });

    expect(await prisma.session.count({ where: { user_id: userId } })).toBe(0);
    expect(await prisma.passwordResetToken.count()).toBe(0);
    await expect(login.execute({ email: EMAIL, password: OLD_PASSWORD, remember: false })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    await expect(login.execute({ email: EMAIL, password: NEW_PASSWORD, remember: false })).resolves.toBeTruthy();
  });

  it("rejects a link that was already used", async () => {
    const token = await requestToken();
    await resetPassword.execute({ token, newPassword: NEW_PASSWORD });
    await expect(resetPassword.execute({ token, newPassword: "another-pass-3" })).rejects.toBeInstanceOf(BadRequestError);
  });

  it("lets only one of two simultaneous uses of a link succeed", async () => {
    const token = await requestToken();
    const results = await Promise.allSettled([
      resetPassword.execute({ token, newPassword: NEW_PASSWORD }),
      resetPassword.execute({ token, newPassword: "another-pass-3" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("rejects an expired link", async () => {
    const token = await requestToken();
    await prisma.passwordResetToken.updateMany({ data: { expires_at: new Date(Date.now() - 1000) } });
    await expect(resetPassword.execute({ token, newPassword: NEW_PASSWORD })).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rejects a token that was never issued", async () => {
    await expect(resetPassword.execute({ token: "cd".repeat(32), newPassword: NEW_PASSWORD })).rejects.toBeInstanceOf(
      BadRequestError,
    );
  });
});

describe("LoginUser", () => {
  it("gives the same error for an unknown email as for a wrong password", async () => {
    await expect(login.execute({ email: "nobody@example.test", password: "whatever-1", remember: false })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    await expect(login.execute({ email: EMAIL, password: "wrong-password", remember: false })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
  });
});
