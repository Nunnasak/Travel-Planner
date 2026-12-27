import { expect, test } from "@playwright/test";

const TOKEN = "ab".repeat(32);

test.describe("forgot password", () => {
  test("is linked from the login page", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "ลืมรหัสผ่าน?" }).click();

    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page).toHaveTitle("ลืมรหัสผ่าน · ไปเรื่อย");
    await expect(page.getByRole("heading", { name: "ลืมรหัสผ่าน" })).toBeVisible();
  });

  test("checks the email before sending", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByRole("button", { name: "ส่งลิงก์ตั้งรหัสผ่านใหม่" }).click();
    await expect(page.getByText("ใส่อีเมล", { exact: true })).toBeVisible();

    await page.getByLabel("อีเมล", { exact: true }).fill("not-an-email");
    await page.getByRole("button", { name: "ส่งลิงก์ตั้งรหัสผ่านใหม่" }).click();
    await expect(page.getByText("ใส่อีเมลให้ถูกรูปแบบ เช่น name@example.com")).toBeVisible();
  });

  test("sends the email and shows the same confirmation either way", async ({ page }) => {
    let body: unknown;
    await page.route("**/api/auth/forgot-password", async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ json: { ok: true } });
    });

    await page.goto("/forgot-password");
    await page.getByLabel("อีเมล", { exact: true }).fill("  traveler@example.com ");
    await page.getByRole("button", { name: "ส่งลิงก์ตั้งรหัสผ่านใหม่" }).click();

    await expect(page.getByRole("heading", { name: "เช็กอีเมลของคุณ" })).toBeVisible();
    expect(body).toEqual({ email: "traveler@example.com" });
  });

  test("shows the wait message when rate limited", async ({ page }) => {
    await page.route("**/api/auth/forgot-password", (route) =>
      route.fulfill({ status: 429, json: { message: "Too many attempts. Wait a moment and try again." } }),
    );

    await page.goto("/forgot-password");
    await page.getByLabel("อีเมล", { exact: true }).fill("traveler@example.com");
    await page.getByRole("button", { name: "ส่งลิงก์ตั้งรหัสผ่านใหม่" }).click();

    await expect(page.getByText("ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่")).toBeVisible();
  });
});

test.describe("reset password", () => {
  test("explains a broken link instead of showing the form", async ({ page }) => {
    await page.goto("/reset-password?token=nope");
    await expect(page.getByRole("heading", { name: "ลิงก์นี้ใช้ไม่ได้" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ขอลิงก์ใหม่" })).toHaveAttribute("href", "/forgot-password");
  });

  test("checks the passwords before sending", async ({ page }) => {
    await page.goto(`/reset-password?token=${TOKEN}`);
    await page.getByLabel("รหัสผ่านใหม่", { exact: true }).fill("short");
    await page.getByLabel("ยืนยันรหัสผ่านใหม่", { exact: true }).fill("different");
    await page.getByRole("button", { name: "ตั้งรหัสผ่านใหม่" }).click();

    await expect(page.getByText("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร")).toBeVisible();
    await expect(page.getByText("รหัสผ่านทั้งสองช่องไม่ตรงกัน")).toBeVisible();
  });

  test("sends the token and new password, then shows the notice on login", async ({ page }) => {
    let body: unknown;
    await page.route("**/api/auth/reset-password", async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ json: { ok: true } });
    });

    await page.goto(`/reset-password?token=${TOKEN}`);
    await page.getByLabel("รหัสผ่านใหม่", { exact: true }).fill("new-password-1");
    await page.getByLabel("ยืนยันรหัสผ่านใหม่", { exact: true }).fill("new-password-1");
    await page.getByRole("button", { name: "ตั้งรหัสผ่านใหม่" }).click();

    await expect(page).toHaveURL(/\/login\?reset=1$/);
    await expect(page.getByText("ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย")).toBeVisible();
    expect(body).toEqual({ token: TOKEN, newPassword: "new-password-1" });
  });

  test("tells the user when the link has expired", async ({ page }) => {
    await page.route("**/api/auth/reset-password", (route) =>
      route.fulfill({ status: 400, json: { message: "This reset link is invalid or has expired." } }),
    );

    await page.goto(`/reset-password?token=${TOKEN}`);
    await page.getByLabel("รหัสผ่านใหม่", { exact: true }).fill("new-password-1");
    await page.getByLabel("ยืนยันรหัสผ่านใหม่", { exact: true }).fill("new-password-1");
    await page.getByRole("button", { name: "ตั้งรหัสผ่านใหม่" }).click();

    await expect(page.getByText("ลิงก์ตั้งรหัสผ่านใหม่นี้ใช้ไม่ได้หรือหมดอายุแล้ว ขอลิงก์ใหม่อีกครั้ง")).toBeVisible();
  });
});
