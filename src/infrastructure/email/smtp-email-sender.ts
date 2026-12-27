import nodemailer, { type Transporter } from "nodemailer";
import type { EmailMessage, EmailSender } from "@/core/ports/email-sender";

// Sends through Gmail with an app password. The sender name reads as no-reply; the address is the Gmail account.
export class GmailEmailSender implements EmailSender {
  private transporter: Transporter;

  constructor(private user: string, appPassword: string, private fromName = "ไปเรื่อย (no-reply)") {
    this.transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass: appPassword },
    });
  }

  async send(message: EmailMessage) {
    await this.transporter.sendMail({ from: { name: this.fromName, address: this.user }, ...message });
  }
}
