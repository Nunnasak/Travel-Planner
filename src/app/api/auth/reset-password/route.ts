import { NextResponse } from "next/server";
import { resetPasswordSchema } from "@/core/schema/auth";
import { container } from "@/infrastructure/container";
import { errorResponse } from "@/lib/api-response";
import { readJson } from "@/lib/route-params";
import { enforceLimit, clientIp, MINUTE } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    await enforceLimit(`reset:ip:${clientIp(request)}`, 10, 15 * MINUTE);
    const input = resetPasswordSchema.parse(await readJson(request));
    await container.resetPassword.execute(input);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
