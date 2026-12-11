import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "ลืมรหัสผ่าน · ไปเรื่อย" };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
