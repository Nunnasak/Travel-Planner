import type { EmailMessage, EmailSender } from "@/core/ports/email-sender";

// Local development without Gmail credentials: print the email instead of sending it.
export class ConsoleEmailSender implements EmailSender {
  async send(message: EmailMessage) {
    console.info(`\n[email] to ${message.to}: ${message.subject}\n${message.text}\n`);
  }
}

// Production without credentials: fail loudly in the logs rather than pretend the email went out.
export class UnconfiguredEmailSender implements EmailSender {
  async send(): Promise<void> {
    throw new Error("Email is not configured: set GMAIL_USER and GMAIL_APP_PASSWORD.");
  }
}
