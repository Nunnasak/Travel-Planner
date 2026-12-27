import type { EmailSender } from "@/core/ports/email-sender";
import { ConsoleEmailSender, UnconfiguredEmailSender } from "./console-email-sender";
import { ResendEmailSender } from "./resend-email-sender";
import { GmailEmailSender } from "./smtp-email-sender";

type Env = Record<string, string | undefined>;

/** Resend when its key is set, otherwise Gmail, otherwise the log (development) or an error (production). */
export function createEmailSender(env: Env = process.env): EmailSender {
  if (env.RESEND_API_KEY) return new ResendEmailSender(env.RESEND_API_KEY, env.RESEND_FROM || undefined);
  if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) {
    return new GmailEmailSender(env.GMAIL_USER, env.GMAIL_APP_PASSWORD);
  }
  return env.NODE_ENV === "production" ? new UnconfiguredEmailSender() : new ConsoleEmailSender();
}
