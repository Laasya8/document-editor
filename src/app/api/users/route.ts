import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { listUsers, requireSessionUser } from "@/lib/services/auth.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSessionUser();
    const users = await listUsers();
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}
