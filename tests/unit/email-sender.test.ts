import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsoleEmailSender, UnconfiguredEmailSender } from "@/infrastructure/email/console-email-sender";
import { createEmailSender } from "@/infrastructure/email/create-email-sender";
import { ResendEmailSender } from "@/infrastructure/email/resend-email-sender";
import { GmailEmailSender } from "@/infrastructure/email/smtp-email-sender";
import { appUrl } from "@/lib/app-url";

const MESSAGE = { to: "traveller@example.test", subject: "Hi", text: "text", html: "<p>html</p>" };
const RESEND = { RESEND_API_KEY: "re_test" };
const GMAIL = { GMAIL_USER: "app@example.test", GMAIL_APP_PASSWORD: "test-app-password" };

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("createEmailSender", () => {
  it("prefers Resend, then Gmail", () => {
    expect(createEmailSender({ ...RESEND, ...GMAIL })).toBeInstanceOf(ResendEmailSender);
    expect(createEmailSender(GMAIL)).toBeInstanceOf(GmailEmailSender);
  });

  it("logs in development but fails in production when nothing is configured", async () => {
    expect(createEmailSender({ NODE_ENV: "development" })).toBeInstanceOf(ConsoleEmailSender);
    const sender = createEmailSender({ NODE_ENV: "production" });
    expect(sender).toBeInstanceOf(UnconfiguredEmailSender);
    await expect(sender.send(MESSAGE)).rejects.toThrow("not configured");
  });
});

describe("ResendEmailSender", () => {
  it("posts the email with the key and a User-Agent", async () => {
    const fetchMock = stubFetch(Response.json({ id: "1" }));
    await createEmailSender({ ...RESEND, RESEND_FROM: "noreply@example.test" }).send(MESSAGE);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer re_test");
    expect(headers.get("user-agent")).toBeTruthy();
    expect(JSON.parse(String(init?.body))).toEqual({ from: "ไปเรื่อย <noreply@example.test>", ...MESSAGE });
  });

  it.each([undefined, ""])("uses Resend's test address when RESEND_FROM is %j", async (from) => {
    const fetchMock = stubFetch(Response.json({ id: "1" }));
    await createEmailSender({ ...RESEND, RESEND_FROM: from }).send(MESSAGE);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).from).toBe("ไปเรื่อย <onboarding@resend.dev>");
  });

  it("throws Resend's reason without leaking the key", async () => {
    stubFetch(Response.json({ message: "verify a domain" }, { status: 403 }));
    const error: Error = await createEmailSender(RESEND).send(MESSAGE).then(
      () => { throw new Error("expected a rejection"); },
      (reason) => reason,
    );
    expect(error.message).toContain("403");
    expect(error.message).toContain("verify a domain");
    expect(error.message).not.toContain("re_test");
  });
});

describe("appUrl", () => {
  const vercel = { VERCEL_PROJECT_PRODUCTION_URL: "app.test", VERCEL_BRANCH_URL: "branch.test" };

  it.each([
    ["APP_URL, without a trailing slash", { ...vercel, APP_URL: "https://my.test/" }, "https://my.test"],
    ["the branch on a preview", { ...vercel, VERCEL_ENV: "preview" }, "https://branch.test"],
    ["the production domain in production", { ...vercel, VERCEL_ENV: "production" }, "https://app.test"],
    ["localhost otherwise", {}, "http://localhost:3000"],
  ])("uses %s", (_label, env, expected) => {
    expect(appUrl(env)).toBe(expected);
  });
});
