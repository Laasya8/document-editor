import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireSessionUser } from "@/lib/services/auth.service";
import { revokeShare, updateShareRole } from "@/lib/services/share.service";
import { updateShareSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; userId: string }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id, userId } = await context.params;
    const body = await request.json();
    const { role } = updateShareSchema.parse(body);

    const share = await updateShareRole(user.id, id, userId, role);
    return NextResponse.json({ share });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id, userId } = await context.params;

    const result = await revokeShare(user.id, id, userId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
