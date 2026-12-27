import {
  AUTOSAVE_SNAPSHOT_INTERVAL_MS,
  MAX_VERSIONS_LISTED,
} from "@/lib/constants";
import { prisma } from "@/lib/db";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { sanitizeDocumentHtml } from "@/lib/sanitize";
import type { DocumentDetail, DocumentVersionView } from "@/lib/types";
import { resolveDocumentRole } from "./document.service";
import type {
  AppDb,
  DocumentVersionRecord,
  DocumentVersionWithUser,
  DocumentWithRelations,
} from "./repository";

const DOC_INCLUDE = {
  owner: true as const,
  shares: {
    include: { user: true as const },
    orderBy: { createdAt: "asc" as const },
  },
};

function toVersionView(version: DocumentVersionWithUser): DocumentVersionView {
  return {
    id: version.id,
    documentId: version.documentId,
    title: version.title,
    content: version.content,
    label: version.label,
    createdAt: version.createdAt.toISOString(),
    savedBy: {
      id: version.savedBy.id,
      email: version.savedBy.email,
      name: version.savedBy.name,
      avatarColor: version.savedBy.avatarColor,
    },
  };
}

function toDocumentDetail(doc: DocumentWithRelations, role: "OWNER" | "EDITOR" | "VIEWER"): DocumentDetail {
  const plainExcerpt = doc.content
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

  return {
    id: doc.id,
    title: doc.title,
    ownerId: doc.ownerId,
    owner: {
      id: doc.owner.id,
      email: doc.owner.email,
      name: doc.owner.name,
      avatarColor: doc.owner.avatarColor,
    },
    role,
    shareCount: doc.shares.length,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    excerpt: plainExcerpt
      ? plainExcerpt.length > 120
        ? `${plainExcerpt.slice(0, 120).trimEnd()}…`
        : plainExcerpt
      : "Empty document",
    content: doc.content,
    shares:
      role === "OWNER"
        ? doc.shares.map((s) => ({
            id: s.id,
            documentId: s.documentId,
            userId: s.userId,
            role: s.role,
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
            user: {
              id: s.user.id,
              email: s.user.email,
              name: s.user.name,
              avatarColor: s.user.avatarColor,
            },
          }))
        : [],
  };
}

/**
 * Records a version snapshot following Google Docs semantics:
 * - Always creates a NEW snapshot when `force` is true (initial, manual, import, restore, named).
 * - Always creates a NEW snapshot on autosave if:
 *     1. No previous version exists, OR
 *     2. A different user made the edit (`latest.savedById !== savedById`), OR
 *     3. The latest version is a labeled checkpoint (so we never overwrite named/initial/manual versions), OR
 *     4. The latest rolling autosave is older than `AUTOSAVE_SNAPSHOT_INTERVAL_MS`.
 * - Otherwise (same user, unlabeled rolling autosave within the interval),
 *   updates that rolling snapshot in-place so Version History always reflects the latest edits
 *   without flooding the timeline on every keystroke.
 */
export async function maybeRecordVersionSnapshot(
  input: {
    documentId: string;
    title: string;
    content: string;
    savedById: string;
    label?: string | null;
    force?: boolean;
    now?: Date;
  },
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentVersionView | null> {
  const latest = (await db.documentVersion.findFirst({
    where: { documentId: input.documentId },
    orderBy: { createdAt: "desc" },
  })) as DocumentVersionRecord | null;

  const isIdentical =
    latest !== null &&
    latest.title === input.title &&
    latest.content === input.content &&
    latest.savedById === input.savedById;

  // Skip identical content unless explicitly creating a labeled checkpoint
  if (isIdentical && !(input.force && input.label)) {
    return null;
  }

  const now = input.now ?? new Date();

  if (!input.force && latest !== null) {
    const isSameAuthor = latest.savedById === input.savedById;
    const isRollingAutosave = latest.label === null;
    const ageMs = now.getTime() - latest.createdAt.getTime();

    if (isSameAuthor && isRollingAutosave && ageMs < AUTOSAVE_SNAPSHOT_INTERVAL_MS) {
      const updated = await db.documentVersion.update({
        where: { id: latest.id },
        data: {
          title: input.title,
          content: input.content,
          createdAt: now,
        },
        include: { savedBy: true },
      });
      return toVersionView(updated);
    }
  }

  const created = await db.documentVersion.create({
    data: {
      documentId: input.documentId,
      title: input.title,
      content: input.content,
      savedById: input.savedById,
      label: input.label ?? null,
    },
    include: { savedBy: true },
  });

  return toVersionView(created);
}

export async function listDocumentVersions(
  userId: string,
  documentId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentVersionView[]> {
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

  const versions = await db.documentVersion.findMany({
    where: { documentId },
    include: { savedBy: true },
    orderBy: { createdAt: "desc" },
    take: MAX_VERSIONS_LISTED,
  });

  return versions.map(toVersionView);
}

export async function createNamedVersion(
  userId: string,
  documentId: string,
  label?: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentVersionView> {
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
  if (role === "VIEWER") {
    throw new ForbiddenError("Viewers cannot save document versions");
  }

  const created = await db.documentVersion.create({
    data: {
      documentId,
      title: doc.title,
      content: doc.content,
      savedById: userId,
      label: label?.trim() || "Named version",
    },
    include: { savedBy: true },
  });

  return toVersionView(created);
}

export async function restoreDocumentVersion(
  userId: string,
  documentId: string,
  versionId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<{ document: DocumentDetail; versions: DocumentVersionView[] }> {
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
  if (role === "VIEWER") {
    throw new ForbiddenError("Viewers have read-only access and cannot restore versions");
  }

  const targetVersion = (await db.documentVersion.findFirst({
    where: { id: versionId, documentId },
    include: { savedBy: true },
  })) as DocumentVersionWithUser | null;

  if (!targetVersion) {
    throw new NotFoundError("Version not found for this document");
  }

  // Save a reversible safety checkpoint of the current state if it differs from the target
  if (doc.title !== targetVersion.title || doc.content !== targetVersion.content) {
    await maybeRecordVersionSnapshot(
      {
        documentId,
        title: doc.title,
        content: doc.content,
        savedById: userId,
        label: "Before restore",
        force: true,
      },
      db
    );
  }

  const updated = await db.document.update({
    where: { id: documentId },
    data: {
      title: targetVersion.title,
      content: sanitizeDocumentHtml(targetVersion.content),
    },
    include: DOC_INCLUDE,
  });

  const restoredLabel = targetVersion.label
    ? `Restored "${targetVersion.label}"`
    : "Restored previous version";

  await db.documentVersion.create({
    data: {
      documentId,
      title: updated.title,
      content: updated.content,
      savedById: userId,
      label: restoredLabel.slice(0, 80),
    },
    include: { savedBy: true },
  });

  const versions = await db.documentVersion.findMany({
    where: { documentId },
    include: { savedBy: true },
    orderBy: { createdAt: "desc" },
    take: MAX_VERSIONS_LISTED,
  });

  return {
    document: toDocumentDetail(updated, role),
    versions: versions.map(toVersionView),
  };
}
