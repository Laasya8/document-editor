import { prisma } from "@/lib/db";
import { BadRequestError, ForbiddenError, NotFoundError } from "@/lib/errors";
import type { DocumentShareView, ShareRoleValue } from "@/lib/types";
import type { AppDb, ShareWithUser } from "./repository";

const DOC_INCLUDE = {
  owner: true as const,
  shares: {
    include: { user: true as const },
    orderBy: { createdAt: "asc" as const },
  },
};

function toShareView(share: ShareWithUser): DocumentShareView {
  return {
    id: share.id,
    documentId: share.documentId,
    userId: share.userId,
    role: share.role,
    createdAt: share.createdAt.toISOString(),
    updatedAt: share.updatedAt.toISOString(),
    user: {
      id: share.user.id,
      email: share.user.email,
      name: share.user.name,
      avatarColor: share.user.avatarColor,
    },
  };
}

async function assertOwner(documentId: string, actorUserId: string, db: AppDb) {
  const doc = await db.document.findUnique({
    where: { id: documentId },
    include: DOC_INCLUDE,
  });

  if (!doc) {
    throw new NotFoundError("Document not found");
  }

  if (doc.ownerId !== actorUserId) {
    throw new ForbiddenError("Only the document owner can manage sharing settings");
  }

  return doc;
}

export async function listDocumentShares(
  actorUserId: string,
  documentId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentShareView[]> {
  const doc = await assertOwner(documentId, actorUserId, db);
  return doc.shares.map(toShareView);
}

export async function grantOrUpdateShare(
  actorUserId: string,
  documentId: string,
  targetEmail: string,
  role: ShareRoleValue,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentShareView> {
  const normalizedEmail = targetEmail.trim().toLowerCase();

  // Run ownership check and target user lookup in parallel
  const [doc, targetUser] = await Promise.all([
    assertOwner(documentId, actorUserId, db),
    db.user.findUnique({ where: { email: normalizedEmail } }),
  ]);

  if (!targetUser) {
    throw new NotFoundError(`No user found with email ${normalizedEmail}`);
  }

  if (targetUser.id === doc.ownerId) {
    throw new BadRequestError("The document owner already has full access");
  }

  const share = await db.documentShare.upsert({
    where: {
      documentId_userId: {
        documentId,
        userId: targetUser.id,
      },
    },
    update: {
      role,
      createdById: actorUserId,
    },
    create: {
      documentId,
      userId: targetUser.id,
      role,
      createdById: actorUserId,
    },
    include: { user: true },
  });

  return toShareView(share);
}

export async function updateShareRole(
  actorUserId: string,
  documentId: string,
  targetUserId: string,
  role: ShareRoleValue,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentShareView> {
  const doc = await assertOwner(documentId, actorUserId, db);

  // Reuse shares already loaded by assertOwner instead of an extra DB round trip
  if (!doc.shares.some((share) => share.userId === targetUserId)) {
    throw new NotFoundError("Collaborator does not have access to this document");
  }

  const updated = await db.documentShare.update({
    where: {
      documentId_userId: {
        documentId,
        userId: targetUserId,
      },
    },
    data: { role },
    include: { user: true },
  });

  return toShareView(updated);
}

export async function revokeShare(
  actorUserId: string,
  documentId: string,
  targetUserId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<{ revokedUserId: string }> {
  const doc = await assertOwner(documentId, actorUserId, db);

  // Reuse shares already loaded by assertOwner instead of an extra DB round trip
  if (!doc.shares.some((share) => share.userId === targetUserId)) {
    throw new NotFoundError("Collaborator does not have access to this document");
  }

  await db.documentShare.delete({
    where: {
      documentId_userId: {
        documentId,
        userId: targetUserId,
      },
    },
  });

  return { revokedUserId: targetUserId };
}
