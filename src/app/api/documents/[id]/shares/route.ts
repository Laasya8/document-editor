import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireSessionUser } from "@/lib/services/auth.service";
import {
  grantOrUpdateShare,
  listDocumentShares,
} from "@/lib/services/share.service";
import { createShareSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const shares = await listDocumentShares(user.id, id);
    return NextResponse.json({ shares });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = await request.json();
    const { email, role } = createShareSchema.parse(body);

    const share = await grantOrUpdateShare(user.id, id, email, role);
    return NextResponse.json({ share }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
