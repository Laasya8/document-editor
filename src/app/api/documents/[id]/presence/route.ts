import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireSessionUser } from "@/lib/services/auth.service";
import { heartbeatDocumentPresence } from "@/lib/services/presence.service";
import { presenceHeartbeatSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => ({}));
    const { isTyping } = presenceHeartbeatSchema.parse(rawBody);

    const result = await heartbeatDocumentPresence(user.id, id, isTyping);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
