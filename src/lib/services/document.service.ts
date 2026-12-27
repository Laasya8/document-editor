import {
  DEFAULT_DOCUMENT_CONTENT,
  DEFAULT_DOCUMENT_TITLE,
} from "@/lib/constants";
import { prisma } from "@/lib/db";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { sanitizeDocumentHtml } from "@/lib/sanitize";
import type {
  DocumentAccessRole,
  DocumentDetail,
  DocumentListItem,
  DocumentShareView,
  UserSummary,
} from "@/lib/types";
import { maybeRecordVersionSnapshot } from "./version.service";
import type {
  AppDb,
  DocumentWithRelations,
  ShareWithUser,
  UserRecord,
} from "./repository";

const DOC_INCLUDE = {
  owner: true as const,
  shares: {
    include: { user: true as const },
    orderBy: { createdAt: "asc" as const },
  },
};

function toUserSummary(user: UserRecord): UserSummary {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarColor: user.avatarColor,
  };
}

function toShareView(share: ShareWithUser): DocumentShareView {
  return {
    id: share.id,
    documentId: share.documentId,
    userId: share.userId,
    role: share.role,
    createdAt: share.createdAt.toISOString(),
    updatedAt: share.updatedAt.toISOString(),
    user: toUserSummary(share.user),
  };
}

export function stripHtmlToExcerpt(html: string, maxLength = 120): string {
  const plain = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (!plain) return "Empty document";
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength).trimEnd()}…`;
}

export function resolveDocumentRole(
  doc: Pick<DocumentWithRelations, "ownerId" | "shares">,
  userId: string
): DocumentAccessRole | null {
  if (doc.ownerId === userId) {
    return "OWNER";
  }
  const share = doc.shares.find((item) => item.userId === userId);
  return share ? share.role : null;
}

function toListItem(doc: DocumentWithRelations, role: DocumentAccessRole): DocumentListItem {
  return {
    id: doc.id,
    title: doc.title,
    ownerId: doc.ownerId,
    owner: toUserSummary(doc.owner),
    role,
    shareCount: doc.shares.length,
    sharedWith: doc.shares.slice(0, 4).map((share) => toUserSummary(share.user)),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    excerpt: stripHtmlToExcerpt(doc.content),
  };
}

function toDetail(doc: DocumentWithRelations, role: DocumentAccessRole): DocumentDetail {
  return {
    ...toListItem(doc, role),
    content: doc.content,
    shares: role === "OWNER" ? doc.shares.map(toShareView) : [],
  };
}

export async function listDocumentsForUser(
  userId: string,
  searchQuery?: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<{ owned: DocumentListItem[]; shared: DocumentListItem[] }> {
  const docs = await db.document.findMany({
    where: {
      OR: [{ ownerId: userId }, { shares: { some: { userId } } }],
    },
    include: DOC_INCLUDE,
    orderBy: { updatedAt: "desc" },
  });

  const normalizedQuery = searchQuery?.trim().toLowerCase() ?? "";
  const owned: DocumentListItem[] = [];
  const shared: DocumentListItem[] = [];

  for (const doc of docs) {
    if (normalizedQuery && !doc.title.toLowerCase().includes(normalizedQuery)) {
      continue;
    }
    const role = resolveDocumentRole(doc, userId);
    if (!role) continue;

    const item = toListItem(doc, role);
    if (role === "OWNER") {
      owned.push(item);
    } else {
      shared.push(item);
    }
  }

  return { owned, shared };
}

export async function createDocument(
  userId: string,
  input: { title?: string; content?: string; versionLabel?: string },
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentDetail> {
  const title = input.title?.trim() || DEFAULT_DOCUMENT_TITLE;
  const content = sanitizeDocumentHtml(input.content ?? DEFAULT_DOCUMENT_CONTENT);

  const created = await db.document.create({
    data: {
      title,
      content,
      ownerId: userId,
    },
    include: DOC_INCLUDE,
  });

  await db.documentVersion.create({
    data: {
      documentId: created.id,
      title: created.title,
      content: created.content,
      savedById: userId,
      label: input.versionLabel ?? "Initial version",
    },
    include: { savedBy: true },
  });

  return toDetail(created, "OWNER");
}

export async function getDocumentForUser(
  userId: string,
  documentId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentDetail> {
  const doc = await db.document.findUnique({
    where: { id: documentId },
    include: DOC_INCLUDE,
  });

  if (!doc) {
    throw new NotFoundError("Document not found");
  }

  const role = resolveDocumentRole(doc, userId);
  if (!role) {
    throw new ForbiddenError("You do not have access to this document");
  }

  return toDetail(doc, role);
}

export async function updateDocumentForUser(
  userId: string,
  documentId: string,
  input: { title?: string; content?: string; saveSource?: "autosave" | "manual" },
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentDetail> {
  const existing = await db.document.findUnique({
    where: { id: documentId },
    include: DOC_INCLUDE,
  });

  if (!existing) {
    throw new NotFoundError("Document not found");
  }

  const role = resolveDocumentRole(existing, userId);
  if (!role) {
    throw new ForbiddenError("You do not have access to this document");
  }
  if (role === "VIEWER") {
    throw new ForbiddenError("Viewers have read-only access and cannot edit this document");
  }

  const data: { title?: string; content?: string } = {};
  if (input.title !== undefined) {
    data.title = input.title.trim();
  }
  if (input.content !== undefined) {
    data.content = sanitizeDocumentHtml(input.content);
  }

  const updated = await db.document.update({
    where: { id: documentId },
    data,
    include: DOC_INCLUDE,
  });

  const isManual = input.saveSource === "manual";
  await maybeRecordVersionSnapshot(
    {
      documentId: updated.id,
      title: updated.title,
      content: updated.content,
      savedById: userId,
      label: isManual ? "Manual save" : null,
      force: isManual,
    },
    db
  );

  return toDetail(updated, role);
}

export async function appendContentToDocument(
  userId: string,
  documentId: string,
  importedHtml: string,
  mode: "append" | "replace" = "append",
  db: AppDb = prisma as unknown as AppDb,
  sourceFileName?: string
): Promise<DocumentDetail> {
  const existing = await db.document.findUnique({
    where: { id: documentId },
    include: DOC_INCLUDE,
  });

  if (!existing) {
    throw new NotFoundError("Document not found");
  }

  const role = resolveDocumentRole(existing, userId);
  if (!role) {
    throw new ForbiddenError("You do not have access to this document");
  }
  if (role === "VIEWER") {
    throw new ForbiddenError("Viewers cannot import content into a read-only document");
  }

  const sanitizedImport = sanitizeDocumentHtml(importedHtml);
  const existingEmpty =
    existing.content.trim() === "" || existing.content.trim() === "<p></p>";

  if (mode === "replace" && !existingEmpty) {
    await maybeRecordVersionSnapshot(
      {
        documentId,
        title: existing.title,
        content: existing.content,
        savedById: userId,
        label: "Before import replace",
        force: true,
      },
      db
    );
  }

  const nextContent =
    mode === "replace" || existingEmpty
      ? sanitizedImport
      : sanitizeDocumentHtml(`${existing.content}\n<hr />\n${sanitizedImport}`);

  const label = sourceFileName
    ? `Imported ${sourceFileName}`.slice(0, 80)
    : "Imported file";

  // Execute document update and version snapshot in parallel to avoid sequential round trips
  const [updated] = await Promise.all([
    db.document.update({
      where: { id: documentId },
      data: { content: nextContent },
      include: DOC_INCLUDE,
    }),
    db.documentVersion.create({
      data: {
        documentId,
        title: existing.title,
        content: nextContent,
        savedById: userId,
        label,
      },
      include: { savedBy: true },
    }),
  ]);

  return toDetail(updated, role);
}

export async function deleteDocumentForUser(
  userId: string,
  documentId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<{ deletedId: string }> {
  const existing = await db.document.findUnique({
    where: { id: documentId },
    include: DOC_INCLUDE,
  });

  if (!existing) {
    throw new NotFoundError("Document not found");
  }

  if (existing.ownerId !== userId) {
    throw new ForbiddenError("Only the document owner can delete this document");
  }

  await db.document.delete({ where: { id: documentId } });
  return { deletedId: documentId };
}

export async function duplicateDocumentForUser(
  userId: string,
  documentId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentDetail> {
  const existing = await db.document.findUnique({
    where: { id: documentId },
    include: DOC_INCLUDE,
  });

  if (!existing) {
    throw new NotFoundError("Document not found");
  }

  const role = resolveDocumentRole(existing, userId);
  if (!role) {
    throw new ForbiddenError("You do not have access to duplicate this document");
  }

  const copyTitle = `${existing.title} (Copy)`.slice(0, 200);
  return createDocument(
    userId,
    {
      title: copyTitle,
      content: existing.content,
      versionLabel: `Duplicated from ${existing.title}`.slice(0, 80),
    },
    db
  );
}
