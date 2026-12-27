import { PRESENCE_ACTIVE_WINDOW_MS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { DocumentPresenceView } from "@/lib/types";
import { resolveDocumentRole } from "./document.service";
import type { AppDb } from "./repository";

const DOC_INCLUDE = {
  owner: true as const,
  shares: {
    include: { user: true as const },
    orderBy: { createdAt: "asc" as const },
  },
};

export async function heartbeatDocumentPresence(
  userId: string,
  documentId: string,
  isTyping: boolean,
  db: AppDb = prisma as unknown as AppDb,
  now: Date = new Date()
): Promise<{
  activeCollaborators: DocumentPresenceView[];
  openCommentCount: number;
  documentUpdatedAt: string;
}> {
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

  const cutoff = new Date(now.getTime() - PRESENCE_ACTIVE_WINDOW_MS);

  const [, activeRows, openCommentCount] = await Promise.all([
    db.documentPresence.upsert({
      where: {
        documentId_userId: {
          documentId,
          userId,
        },
      },
      update: {
        isTyping: role === "VIEWER" ? false : isTyping,
        lastSeenAt: now,
      },
      create: {
        documentId,
        userId,
        isTyping: role === "VIEWER" ? false : isTyping,
        lastSeenAt: now,
      },
    }),
    db.documentPresence.findMany({
      where: {
        documentId,
        lastSeenAt: { gte: cutoff },
      },
      include: { user: true },
      orderBy: { lastSeenAt: "desc" },
    }),
    db.documentComment.count({
      where: { documentId, status: "OPEN" },
    }),
  ]);

  const activeCollaborators: DocumentPresenceView[] = activeRows
    .filter((row) => row.userId !== userId)
    .map((row) => ({
      user: {
        id: row.user.id,
        email: row.user.email,
        name: row.user.name,
        avatarColor: row.user.avatarColor,
      },
      isTyping: row.isTyping,
      lastSeenAt: row.lastSeenAt.toISOString(),
    }));

  return {
    activeCollaborators,
    openCommentCount,
    documentUpdatedAt: doc.updatedAt.toISOString(),
  };
}
