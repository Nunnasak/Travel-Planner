import { describe, expect, it } from "vitest";
import { forgotPasswordSchema, registerSchema, resetPasswordSchema } from "@/core/schema/auth";

const TOKEN = "ab".repeat(32);

describe("registerSchema", () => {
  const input = { email: "name@example.com", username: "traveler", password: "secret123" };

  it("accepts a sign-up that accepts the terms", () => {
    expect(registerSchema.safeParse({ ...input, acceptTerms: true }).success).toBe(true);
  });

  it.each([undefined, false, "true"])("rejects a sign-up when acceptTerms is %j", (acceptTerms) => {
    expect(registerSchema.safeParse({ ...input, acceptTerms }).success).toBe(false);
  });
});

describe("forgotPasswordSchema", () => {
  it("trims and lowercases the email", () => {
    expect(forgotPasswordSchema.parse({ email: "  Name@Example.COM " })).toEqual({ email: "name@example.com" });
  });

  it("rejects something that isn't an email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "nope" }).success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("accepts a 64-character hex token and a long enough password", () => {
    expect(resetPasswordSchema.safeParse({ token: TOKEN, newPassword: "new-password-1" }).success).toBe(true);
  });

  it.each(["", "short", TOKEN.toUpperCase(), `${TOKEN}0`, "zz".repeat(32)])("rejects the token %j", (token) => {
    expect(resetPasswordSchema.safeParse({ token, newPassword: "new-password-1" }).success).toBe(false);
  });

  it("rejects a password under 8 characters", () => {
    expect(resetPasswordSchema.safeParse({ token: TOKEN, newPassword: "short" }).success).toBe(false);
  });

  it("rejects a password over bcrypt's 72-byte limit", () => {
    expect(resetPasswordSchema.safeParse({ token: TOKEN, newPassword: "ก".repeat(25) }).success).toBe(false);
  });
});
