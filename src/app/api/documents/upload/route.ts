import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { BadRequestError } from "@/lib/errors";
import { requireSessionUser } from "@/lib/services/auth.service";
import { createDocument } from "@/lib/services/document.service";
import { parseUploadedDocumentFile } from "@/lib/services/file-parser.service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const [user, formData] = await Promise.all([
      requireSessionUser(),
      request.formData(),
    ]);
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new BadRequestError("Please select a file to upload");
    }

    const customTitle = formData.get("title");
    const buffer = Buffer.from(await file.arrayBuffer());

    const parsed = await parseUploadedDocumentFile({
      fileName: file.name,
      buffer,
      mimeType: file.type,
    });

    const title =
      typeof customTitle === "string" && customTitle.trim()
        ? customTitle.trim()
        : parsed.title;

    const document = await createDocument(user.id, {
      title,
      content: parsed.html,
      versionLabel: `Imported ${file.name}`.slice(0, 80),
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
