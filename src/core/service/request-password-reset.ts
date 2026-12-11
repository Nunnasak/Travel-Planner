import type { UserRepository } from "@/core/ports/user-repository";
import type { PasswordResetRepository } from "@/core/ports/password-reset-repository";
import type { SessionTokenGenerator } from "@/core/ports/session-token-generator";
import type { EmailSender } from "@/core/ports/email-sender";
import { RESET_TOKEN_TTL_MS } from "@/core/constants/auth.constants";

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export class RequestPasswordReset {
  constructor(
    private users: UserRepository,
    private resets: PasswordResetRepository,
    private tokens: SessionTokenGenerator,
    private email: EmailSender,
    /** Builds the link from a configured base URL, never from the request's Host header. */
    private resetUrl: (token: string) => string
  ) {}

  /** Does nothing for an unknown email, so callers can answer the same way either way. */
  async execute(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) return;

    const { token, tokenHash } = this.tokens.generate();
    await this.resets.replaceForUser({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    });

    const link = this.resetUrl(token);
    const minutes = RESET_TOKEN_TTL_MS / 60000;
    await this.email.send({
      to: user.email,
      subject: "ตั้งรหัสผ่านใหม่ · ไปเรื่อย",
      text: [
        `สวัสดี ${user.name}`,
        "",
        "มีคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีไปเรื่อยของคุณ เปิดลิงก์นี้เพื่อตั้งรหัสผ่านใหม่:",
        link,
        "",
        `ลิงก์ใช้ได้ ${minutes} นาทีและใช้ได้ครั้งเดียว ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ตามปกติ`,
        "",
        "อีเมลนี้ส่งอัตโนมัติ ไม่ต้องตอบกลับ",
      ].join("\n"),
      html: `<p>สวัสดี ${escapeHtml(user.name)}</p>
<p>มีคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีไปเรื่อยของคุณ</p>
<p><a href="${escapeHtml(link)}">ตั้งรหัสผ่านใหม่</a></p>
<p>ลิงก์ใช้ได้ ${minutes} นาทีและใช้ได้ครั้งเดียว ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ตามปกติ</p>
<p style="color:#888">อีเมลนี้ส่งอัตโนมัติ ไม่ต้องตอบกลับ</p>`,
    });
  }
}
