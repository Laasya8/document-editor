import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireSessionUser } from "@/lib/services/auth.service";
import { restoreDocumentVersion } from "@/lib/services/version.service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; versionId: string }>;
};

export async function POST(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id, versionId } = await context.params;
    const result = await restoreDocumentVersion(user.id, id, versionId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
