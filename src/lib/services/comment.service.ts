import { prisma } from "@/lib/db";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors";
import { escapeHtml, sanitizeDocumentHtml } from "@/lib/sanitize";
import type {
  CommentStatusValue,
  CommentTypeValue,
  DocumentCommentView,
} from "@/lib/types";
import { resolveDocumentRole } from "./document.service";
import type { AppDb, DocumentCommentWithAuthor } from "./repository";

const DOC_INCLUDE = {
  owner: true as const,
  shares: {
    include: { user: true as const },
    orderBy: { createdAt: "asc" as const },
  },
};

function toCommentView(record: DocumentCommentWithAuthor): DocumentCommentView {
  return {
    id: record.id,
    documentId: record.documentId,
    type: record.type,
    status: record.status,
    body: record.body,
    quotedText: record.quotedText,
    suggestedText: record.suggestedText,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    author: {
      id: record.author.id,
      email: record.author.email,
      name: record.author.name,
      avatarColor: record.author.avatarColor,
    },
  };
}

function tryApplySuggestionToHtml(
  html: string,
  quotedText: string | null,
  suggestedText: string | null
): { nextHtml: string; applied: boolean } {
  if (!quotedText || !suggestedText) {
    return { nextHtml: html, applied: false };
  }

  const escapedQuote = escapeHtml(quotedText);
  const escapedSuggestion = escapeHtml(suggestedText);

  if (html.includes(escapedQuote)) {
    return {
      nextHtml: sanitizeDocumentHtml(html.replace(escapedQuote, escapedSuggestion)),
      applied: true,
    };
  }

  if (html.includes(quotedText)) {
    return {
      nextHtml: sanitizeDocumentHtml(html.replace(quotedText, escapedSuggestion)),
      applied: true,
    };
  }

  return { nextHtml: html, applied: false };
}

export async function listDocumentComments(
  userId: string,
  documentId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentCommentView[]> {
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

  const comments = await db.documentComment.findMany({
    where: { documentId },
    include: { author: true },
    orderBy: { createdAt: "desc" },
  });

  return comments.map(toCommentView);
}

export async function createDocumentComment(
  userId: string,
  documentId: string,
  input: {
    type?: CommentTypeValue;
    body: string;
    quotedText?: string;
    suggestedText?: string;
  },
  db: AppDb = prisma as unknown as AppDb
): Promise<DocumentCommentView> {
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

  const type: CommentTypeValue = input.type ?? "COMMENT";
  if (type === "SUGGESTION" && !input.suggestedText?.trim()) {
    throw new BadRequestError("Provide suggested replacement text");
  }

  const created = await db.documentComment.create({
    data: {
      documentId,
      authorId: userId,
      type,
      status: "OPEN",
      body: input.body.trim(),
      quotedText: input.quotedText?.trim() || null,
      suggestedText:
        type === "SUGGESTION" ? input.suggestedText?.trim() || null : null,
    },
    include: { author: true },
  });

  return toCommentView(created);
}

export async function updateDocumentCommentStatus(
  userId: string,
  documentId: string,
  commentId: string,
  action: "resolve" | "reopen" | "accept" | "reject",
  db: AppDb = prisma as unknown as AppDb
): Promise<{
  comment: DocumentCommentView;
  updatedContent?: string;
  applied?: boolean;
}> {
  const [doc, existing] = await Promise.all([
    db.document.findUnique({
      where: { id: documentId },
      include: DOC_INCLUDE,
    }),
    db.documentComment.findFirst({
      where: { id: commentId, documentId },
      include: { author: true },
    }),
  ]);

  if (!doc) {
    throw new NotFoundError("Document not found");
  }

  const role = resolveDocumentRole(doc, userId);
  if (!role) {
    throw new ForbiddenError("You do not have access to this document");
  }

  if (role === "VIEWER") {
    throw new ForbiddenError(
      "Viewers cannot resolve, accept, or reject comments and suggestions"
    );
  }

  if (!existing) {
    throw new NotFoundError("Comment not found");
  }

  if ((action === "accept" || action === "reject") && existing.type !== "SUGGESTION") {
    throw new BadRequestError("Only suggestions can be accepted or rejected");
  }

  const statusMap: Record<typeof action, CommentStatusValue> = {
    resolve: "RESOLVED",
    reopen: "OPEN",
    accept: "ACCEPTED",
    reject: "REJECTED",
  };

  if (action === "accept") {
    const result = tryApplySuggestionToHtml(
      doc.content,
      existing.quotedText,
      existing.suggestedText
    );

    const [updatedComment] = await Promise.all([
      db.documentComment.update({
        where: { id: commentId },
        data: { status: "ACCEPTED" },
        include: { author: true },
      }),
      ...(result.applied
        ? [
            db.document.update({
              where: { id: documentId },
              data: { content: result.nextHtml },
              include: DOC_INCLUDE,
            }),
            db.documentVersion.create({
              data: {
                documentId,
                title: doc.title,
                content: result.nextHtml,
                savedById: userId,
                label: "Accepted suggestion",
              },
              include: { savedBy: true },
            }),
          ]
        : []),
    ]);

    return {
      comment: toCommentView(updatedComment),
      updatedContent: result.applied ? result.nextHtml : undefined,
      applied: result.applied,
    };
  }

  const updated = await db.documentComment.update({
    where: { id: commentId },
    data: { status: statusMap[action] },
    include: { author: true },
  });

  return { comment: toCommentView(updated) };
}

export async function deleteDocumentComment(
  userId: string,
  documentId: string,
  commentId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<{ deletedId: string }> {
  const [doc, existing] = await Promise.all([
    db.document.findUnique({
      where: { id: documentId },
      include: DOC_INCLUDE,
    }),
    db.documentComment.findFirst({
      where: { id: commentId, documentId },
      include: { author: true },
    }),
  ]);

  if (!doc) {
    throw new NotFoundError("Document not found");
  }

  const role = resolveDocumentRole(doc, userId);
  if (!role) {
    throw new ForbiddenError("You do not have access to this document");
  }

  if (!existing) {
    throw new NotFoundError("Comment not found");
  }

  if (existing.authorId !== userId && role !== "OWNER") {
    throw new ForbiddenError(
      "Only the comment author or document owner can delete this comment"
    );
  }

  await db.documentComment.delete({ where: { id: commentId } });
  return { deletedId: commentId };
}
