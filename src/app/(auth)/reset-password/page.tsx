import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "ตั้งรหัสผ่านใหม่ · ไปเรื่อย",
  // Keep the token in the URL out of the Referer sent to any other site.
  referrer: "no-referrer",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ResetPasswordPage({ searchParams }: { searchParams: SP }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) {
    return (
      <section className="auth-card">
        <h1>ลิงก์นี้ใช้ไม่ได้</h1>
        <p className="auth-subtitle">ลิงก์ตั้งรหัสผ่านใหม่ไม่ครบหรือไม่ถูกต้อง ลองขอลิงก์ใหม่อีกครั้ง</p>
        <p className="auth-switch">
          <Link href="/forgot-password" className="link">ขอลิงก์ใหม่</Link>
        </p>
      </section>
    );
  }
  return <ResetPasswordForm token={token} />;
}
