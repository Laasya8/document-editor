import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { getSessionUser, listUsers } from "@/lib/services/auth.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [user, users] = await Promise.all([getSessionUser(), listUsers()]);
    return NextResponse.json({ user, users });
  } catch (error) {
    return handleApiError(error);
  }
}
