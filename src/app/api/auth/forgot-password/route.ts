import { NextResponse } from "next/server";
import { forgotPasswordSchema } from "@/core/schema/auth";
import { container } from "@/infrastructure/container";
import { errorResponse } from "@/lib/api-response";
import { readJson } from "@/lib/route-params";
import { enforceLimit, clientIp, HOUR } from "@/lib/rate-limit";

// Always answers { ok: true } for a valid email, whether or not it has an account,
// so this endpoint can't be used to find out who is registered.
export async function POST(request: Request) {
  try {
    const { email } = forgotPasswordSchema.parse(await readJson(request));
    await enforceLimit(`forgot:ip:${clientIp(request)}`, 10, HOUR);
    await enforceLimit(`forgot:email:${email}`, 3, HOUR);

    try {
      await container.requestPasswordReset.execute(email);
    } catch (error) {
      console.error("Password reset email failed", error);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
