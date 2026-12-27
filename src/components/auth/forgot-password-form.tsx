"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { postJson } from "@/lib/api-client";
import { NETWORK_ERROR } from "@/lib/messages";
import { EMAIL_PATTERN } from "@/lib/validation";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const trimmed = email.trim();
    if (!trimmed) return setError("ใส่อีเมล");
    if (!EMAIL_PATTERN.test(trimmed)) return setError("ใส่อีเมลให้ถูกรูปแบบ เช่น name@example.com");

    setLoading(true);
    try {
      const result = await postJson("/api/auth/forgot-password", { email: trimmed });
      if (result.ok) setSentTo(trimmed);
      else setFormError(result.data.message ?? "ส่งลิงก์ไม่สำเร็จ ลองอีกครั้ง");
    } catch {
      setFormError(NETWORK_ERROR);
    }
    setLoading(false);
  }

  if (sentTo) {
    return (
      <section className="auth-card">
        <h1>เช็กอีเมลของคุณ</h1>
        <p className="auth-subtitle">
          ถ้า {sentTo} มีบัญชีกับเรา เราได้ส่งลิงก์ตั้งรหัสผ่านใหม่ไปแล้ว ลิงก์ใช้ได้ 30 นาที
          ถ้าไม่เจอ ลองดูในโฟลเดอร์สแปม
        </p>
        <p className="auth-switch">
          <Link href="/login" className="link">กลับไปหน้าเข้าสู่ระบบ</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="auth-card">
      <h1>ลืมรหัสผ่าน</h1>
      <p className="auth-subtitle">ใส่อีเมลที่ใช้สมัคร เราจะส่งลิงก์ตั้งรหัสผ่านใหม่ให้</p>

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="อีเมล"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError("");
            setFormError("");
          }}
          error={error || undefined}
        />

        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}

        <Button type="submit" loading={loading} loadingText="กำลังส่ง...">
          ส่งลิงก์ตั้งรหัสผ่านใหม่
        </Button>
      </form>

      <p className="auth-switch">
        นึกออกแล้ว?{" "}
        <Link href="/login" className="link">เข้าสู่ระบบ</Link>
      </p>
    </section>
  );
}
