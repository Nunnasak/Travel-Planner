import type { EmailMessage, EmailSender } from "@/core/ports/email-sender";

const TIMEOUT_MS = 10_000;

// Resend's shared test address. It only delivers to the email of the Resend account itself;
// sending to anyone else needs RESEND_FROM on a domain verified in Resend.
export const RESEND_TEST_FROM = "onboarding@resend.dev";

export class ResendEmailSender implements EmailSender {
  constructor(private apiKey: string, private from = RESEND_TEST_FROM, private fromName = "ไปเรื่อย") {}

  async send(message: EmailMessage) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        // Resend rejects requests without a User-Agent.
        "User-Agent": "travel-planner/1.0",
      },
      body: JSON.stringify({
        from: `${this.fromName} <${this.from}>`,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return;

    const detail = (await response.text().catch(() => "")).slice(0, 500);
    throw new Error(`Resend rejected the email (${response.status}): ${detail}`);
  }
}
