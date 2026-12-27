import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import {
  getSessionCookieOptions,
  switchDemoUser,
} from "@/lib/services/auth.service";
import { switchUserSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId } = switchUserSchema.parse(body);
    const user = await switchDemoUser(userId);

    const response = NextResponse.json({ user });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      user.id,
      getSessionCookieOptions(request.nextUrl.protocol === "https:")
    );
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
