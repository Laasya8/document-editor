import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireSessionUser } from "@/lib/services/auth.service";
import {
  createDocument,
  listDocumentsForUser,
} from "@/lib/services/document.service";
import {
  createDocumentSchema,
  documentListQuerySchema,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await requireSessionUser();
    const { q } = documentListQuerySchema.parse({
      q: request.nextUrl.searchParams.get("q") ?? undefined,
    });

    const result = await listDocumentsForUser(user.id, q);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireSessionUser();
    const rawBody = await request.json().catch(() => ({}));
    const payload = createDocumentSchema.parse(rawBody);

    const document = await createDocument(user.id, payload);
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
