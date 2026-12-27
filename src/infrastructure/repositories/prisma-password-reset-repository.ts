import type { PrismaClient } from "@/generated/prisma/client";
import type { PasswordResetRepository } from "@/core/ports/password-reset-repository";

export class PrismaPasswordResetRepository implements PasswordResetRepository {
  constructor(private prisma: PrismaClient) {}

  async replaceForUser(data: { userId: number; tokenHash: string; expiresAt: Date }) {
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { user_id: data.userId } }),
      this.prisma.passwordResetToken.create({
        data: { user_id: data.userId, token_hash: data.tokenHash, expires_at: data.expiresAt },
      }),
    ]);
  }

  async findValidUserId(tokenHash: string) {
    const row = await this.prisma.passwordResetToken.findFirst({
      where: { token_hash: tokenHash, expires_at: { gt: new Date() } },
      select: { user_id: true },
    });
    return row?.user_id ?? null;
  }

  async completeReset(tokenHash: string, passwordHash: string) {
    return this.prisma.$transaction(async (tx) => {
      const token = await tx.passwordResetToken.findFirst({
        where: { token_hash: tokenHash, expires_at: { gt: new Date() } },
        select: { user_id: true },
      });
      if (!token) return false;

      // Deleting the row locks it, so a second request with the same link waits here and then finds nothing.
      const used = await tx.passwordResetToken.deleteMany({ where: { token_hash: tokenHash } });
      if (used.count === 0) return false;

      await tx.user.update({ where: { user_id: token.user_id }, data: { password_hash: passwordHash } });
      await tx.passwordResetToken.deleteMany({ where: { user_id: token.user_id } });
      await tx.session.deleteMany({ where: { user_id: token.user_id } });
      return true;
    });
  }

  async deleteExpired() {
    await this.prisma.passwordResetToken.deleteMany({ where: { expires_at: { lte: new Date() } } });
  }
}
