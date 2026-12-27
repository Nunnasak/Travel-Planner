"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pickFieldErrors, postJson } from "@/lib/api-client";
import { NETWORK_ERROR } from "@/lib/messages";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

type Errors = Partial<Record<"password" | "confirm", string>>;

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const next: Errors = {};
    if (password.length < PASSWORD_MIN_LENGTH)
      next.password = `รหัสผ่านต้องมีอย่างน้อย ${PASSWORD_MIN_LENGTH} ตัวอักษร`;
    if (!confirm) next.confirm = "ใส่รหัสผ่านอีกครั้ง";
    else if (confirm !== password) next.confirm = "รหัสผ่านทั้งสองช่องไม่ตรงกัน";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    try {
      const result = await postJson("/api/auth/reset-password", { token, newPassword: password });
      if (result.ok) {
        router.push("/login?reset=1");
        return;
      }
      const fieldErrors = pickFieldErrors(result.data.errors, ["newPassword"] as const);
      if (fieldErrors.newPassword) setErrors({ password: fieldErrors.newPassword });
      else setFormError(result.data.message ?? "ตั้งรหัสผ่านใหม่ไม่สำเร็จ ลองอีกครั้ง");
    } catch {
      setFormError(NETWORK_ERROR);
    }
    setLoading(false);
  }

  return (
    <section className="auth-card">
      <h1>ตั้งรหัสผ่านใหม่</h1>
      <p className="auth-subtitle">ตั้งแล้ว ทุกอุปกรณ์ที่เข้าสู่ระบบอยู่จะถูกออกจากระบบ</p>

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="รหัสผ่านใหม่"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder={`อย่างน้อย ${PASSWORD_MIN_LENGTH} ตัวอักษร`}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrors((prev) => ({ ...prev, password: undefined }));
            setFormError("");
          }}
          error={errors.password}
        />

        <Input
          label="ยืนยันรหัสผ่านใหม่"
          name="confirm"
          type="password"
          autoComplete="new-password"
          placeholder="ใส่รหัสผ่านใหม่อีกครั้ง"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            setErrors((prev) => ({ ...prev, confirm: undefined }));
            setFormError("");
          }}
          error={errors.confirm}
        />

        {formError && (
          <p className="form-error" role="alert">
            {formError}{" "}
            <Link href="/forgot-password" className="link">ขอลิงก์ใหม่</Link>
          </p>
        )}

        <Button type="submit" loading={loading} loadingText="กำลังบันทึก...">
          ตั้งรหัสผ่านใหม่
        </Button>
      </form>
    </section>
  );
}
