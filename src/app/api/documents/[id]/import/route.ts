import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { BadRequestError } from "@/lib/errors";
import { requireSessionUser } from "@/lib/services/auth.service";
import { appendContentToDocument } from "@/lib/services/document.service";
import { parseUploadedDocumentFile } from "@/lib/services/file-parser.service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const [user, { id }, formData] = await Promise.all([
      requireSessionUser(),
      context.params,
      request.formData(),
    ]);
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new BadRequestError("Please select a file to import");
    }

    const modeRaw = formData.get("mode");
    const mode = modeRaw === "replace" ? "replace" : "append";
    const buffer = Buffer.from(await file.arrayBuffer());

    const parsed = await parseUploadedDocumentFile({
      fileName: file.name,
      buffer,
      mimeType: file.type,
    });

    const document = await appendContentToDocument(
      user.id,
      id,
      parsed.html,
      mode,
      undefined,
      file.name
    );
    return NextResponse.json({ document });
  } catch (error) {
    return handleApiError(error);
  }
}
