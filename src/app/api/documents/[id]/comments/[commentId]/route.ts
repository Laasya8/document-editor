import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireSessionUser } from "@/lib/services/auth.service";
import {
  deleteDocumentComment,
  updateDocumentCommentStatus,
} from "@/lib/services/comment.service";
import { updateCommentStatusSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; commentId: string }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id, commentId } = await context.params;
    const body = await request.json();
    const { action } = updateCommentStatusSchema.parse(body);

    const result = await updateDocumentCommentStatus(
      user.id,
      id,
      commentId,
      action
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { id, commentId } = await context.params;
    const result = await deleteDocumentComment(user.id, id, commentId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
