import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireSessionUser } from "@/lib/services/auth.service";
import {
  deleteDocumentForUser,
  getDocumentForUser,
  updateDocumentForUser,
} from "@/lib/services/document.service";
import { updateDocumentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const document = await getDocumentForUser(user.id, id);
    return NextResponse.json({ document });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = await request.json();
    const payload = updateDocumentSchema.parse(body);

    const document = await updateDocumentForUser(user.id, id, payload);
    return NextResponse.json({ document });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const result = await deleteDocumentForUser(user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
