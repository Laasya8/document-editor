import type {
  AppDb,
  DocumentCommentRecord,
  DocumentCommentWithAuthor,
  DocumentPresenceRecord,
  DocumentPresenceWithUser,
  DocumentRecord,
  DocumentVersionRecord,
  DocumentVersionWithUser,
  DocumentWithRelations,
  ShareRecord,
  ShareWithUser,
  UserRecord,
} from "@/lib/services/repository";
import type { ShareRoleValue } from "@/lib/types";

export interface MockDbState {
  users: UserRecord[];
  documents: DocumentRecord[];
  shares: ShareRecord[];
  versions: DocumentVersionRecord[];
  comments: DocumentCommentRecord[];
  presences: DocumentPresenceRecord[];
}

export function createMockDb(seed?: Partial<MockDbState>): {
  db: AppDb;
  state: MockDbState;
} {
  let docSeq = 1;
  let shareSeq = 1;
  let versionSeq = 1;
  let commentSeq = 1;
  let presenceSeq = 1;

  const state: MockDbState = {
    users: seed?.users
      ? seed.users.map((u) => ({ ...u }))
      : [
          {
            id: "user_alice",
            email: "alice@ajaia.dev",
            name: "Alice Chen",
            avatarColor: "#2563eb",
            createdAt: new Date("2025-01-01T00:00:00Z"),
          },
          {
            id: "user_bob",
            email: "bob@ajaia.dev",
            name: "Bob Patel",
            avatarColor: "#059669",
            createdAt: new Date("2025-01-01T00:00:00Z"),
          },
          {
            id: "user_carol",
            email: "carol@ajaia.dev",
            name: "Carol Reyes",
            avatarColor: "#7c3aed",
            createdAt: new Date("2025-01-01T00:00:00Z"),
          },
        ],
    documents: seed?.documents ? seed.documents.map((d) => ({ ...d })) : [],
    shares: seed?.shares ? seed.shares.map((s) => ({ ...s })) : [],
    versions: seed?.versions ? seed.versions.map((v) => ({ ...v })) : [],
    comments: seed?.comments ? seed.comments.map((c) => ({ ...c })) : [],
    presences: seed?.presences ? seed.presences.map((p) => ({ ...p })) : [],
  };

  function getUserOrThrow(id: string): UserRecord {
    const user = state.users.find((u) => u.id === id);
    if (!user) throw new Error(`Missing user ${id}`);
    return user;
  }

  function hydrateDocument(doc: DocumentRecord): DocumentWithRelations {
    const shares = state.shares
      .filter((s) => s.documentId === doc.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((s) => ({ ...s, user: getUserOrThrow(s.userId) }));

    return {
      ...doc,
      owner: getUserOrThrow(doc.ownerId),
      shares,
    };
  }

  function hydrateShare(share: ShareRecord): ShareWithUser {
    return {
      ...share,
      user: getUserOrThrow(share.userId),
    };
  }

  function hydrateVersion(version: DocumentVersionRecord): DocumentVersionWithUser {
    return {
      ...version,
      savedBy: getUserOrThrow(version.savedById),
    };
  }

  function hydrateComment(comment: DocumentCommentRecord): DocumentCommentWithAuthor {
    return {
      ...comment,
      author: getUserOrThrow(comment.authorId),
    };
  }

  function hydratePresence(presence: DocumentPresenceRecord): DocumentPresenceWithUser {
    return {
      ...presence,
      user: getUserOrThrow(presence.userId),
    };
  }

  const db: AppDb = {
    user: {
      async findUnique({ where }) {
        if ("id" in where) {
          return state.users.find((u) => u.id === where.id) ?? null;
        }
        return state.users.find((u) => u.email === where.email) ?? null;
      },
      async findMany(args) {
        const list = [...state.users];
        if (args?.orderBy?.name === "asc") {
          list.sort((a, b) => a.name.localeCompare(b.name));
        }
        return list;
      },
    },
    document: {
      async findMany({ where }) {
        const filtered = state.documents.filter((doc) => {
          if (!where.OR || where.OR.length === 0) return true;
          return where.OR.some((clause) => {
            if ("ownerId" in clause) {
              return doc.ownerId === clause.ownerId;
            }
            const userId = clause.shares.some.userId;
            return state.shares.some(
              (s) => s.documentId === doc.id && s.userId === userId
            );
          });
        });

        return filtered
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map(hydrateDocument);
      },
      async findUnique({ where }) {
        const doc = state.documents.find((d) => d.id === where.id);
        return doc ? hydrateDocument(doc) : null;
      },
      async create({ data }) {
        const now = new Date();
        const doc: DocumentRecord = {
          id: `doc_test_${docSeq++}`,
          title: data.title,
          content: data.content,
          ownerId: data.ownerId,
          createdAt: now,
          updatedAt: now,
        };
        state.documents.push(doc);
        return hydrateDocument(doc);
      },
      async update({ where, data }) {
        const doc = state.documents.find((d) => d.id === where.id);
        if (!doc) throw new Error("Document not found");
        if (data.title !== undefined) doc.title = data.title;
        if (data.content !== undefined) doc.content = data.content;
        doc.updatedAt = new Date();
        return hydrateDocument(doc);
      },
      async delete({ where }) {
        const index = state.documents.findIndex((d) => d.id === where.id);
        if (index === -1) throw new Error("Document not found");
        const [removed] = state.documents.splice(index, 1);
        state.shares = state.shares.filter((s) => s.documentId !== where.id);
        state.versions = state.versions.filter((v) => v.documentId !== where.id);
        state.comments = state.comments.filter((c) => c.documentId !== where.id);
        state.presences = state.presences.filter((p) => p.documentId !== where.id);
        return removed;
      },
    },
    documentShare: {
      async findUnique({ where, include }) {
        const { documentId, userId } = where.documentId_userId;
        const share = state.shares.find(
          (s) => s.documentId === documentId && s.userId === userId
        );
        if (!share) return null;
        return include?.user ? hydrateShare(share) : { ...share };
      },
      async findMany({ where }) {
        return state.shares
          .filter((s) => s.documentId === where.documentId)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map(hydrateShare);
      },
      async upsert({ where, update, create }) {
        const { documentId, userId } = where.documentId_userId;
        const existing = state.shares.find(
          (s) => s.documentId === documentId && s.userId === userId
        );
        const now = new Date();
        if (existing) {
          existing.role = update.role as ShareRoleValue;
          existing.createdById = update.createdById;
          existing.updatedAt = now;
          return hydrateShare(existing);
        }
        const created: ShareRecord = {
          id: `share_test_${shareSeq++}`,
          documentId: create.documentId,
          userId: create.userId,
          role: create.role,
          createdById: create.createdById,
          createdAt: now,
          updatedAt: now,
        };
        state.shares.push(created);
        return hydrateShare(created);
      },
      async update({ where, data }) {
        const { documentId, userId } = where.documentId_userId;
        const existing = state.shares.find(
          (s) => s.documentId === documentId && s.userId === userId
        );
        if (!existing) throw new Error("Share not found");
        existing.role = data.role;
        existing.updatedAt = new Date();
        return hydrateShare(existing);
      },
      async delete({ where }) {
        const { documentId, userId } = where.documentId_userId;
        const index = state.shares.findIndex(
          (s) => s.documentId === documentId && s.userId === userId
        );
        if (index === -1) throw new Error("Share not found");
        const [removed] = state.shares.splice(index, 1);
        return removed;
      },
    },
    documentVersion: {
      async findMany({ where, orderBy, take }) {
        const filtered = state.versions
          .filter((v) => v.documentId === where.documentId)
          .sort((a, b) =>
            orderBy.createdAt === "desc"
              ? b.createdAt.getTime() - a.createdAt.getTime()
              : a.createdAt.getTime() - b.createdAt.getTime()
          );
        const sliced = take ? filtered.slice(0, take) : filtered;
        return sliced.map(hydrateVersion);
      },
      async findFirst({ where, include, orderBy }) {
        const filtered = state.versions.filter(
          (v) =>
            v.documentId === where.documentId &&
            (where.id === undefined || v.id === where.id)
        );
        if (filtered.length === 0) return null;
        if (orderBy) {
          filtered.sort((a, b) =>
            orderBy.createdAt === "desc"
              ? b.createdAt.getTime() - a.createdAt.getTime()
              : a.createdAt.getTime() - b.createdAt.getTime()
          );
        }
        const match = filtered[0];
        return include?.savedBy ? hydrateVersion(match) : { ...match };
      },
      async create({ data }) {
        const created: DocumentVersionRecord = {
          id: `ver_test_${versionSeq++}`,
          documentId: data.documentId,
          title: data.title,
          content: data.content,
          savedById: data.savedById,
          label: data.label ?? null,
          createdAt: new Date(Date.now() + versionSeq),
        };
        state.versions.push(created);
        return hydrateVersion(created);
      },
      async update({ where, data }) {
        const existing = state.versions.find((v) => v.id === where.id);
        if (!existing) throw new Error("Version not found");
        if (data.title !== undefined) existing.title = data.title;
        if (data.content !== undefined) existing.content = data.content;
        if (data.createdAt !== undefined) existing.createdAt = data.createdAt;
        return hydrateVersion(existing);
      },
    },
    documentComment: {
      async findMany({ where, orderBy }) {
        return state.comments
          .filter((c) => c.documentId === where.documentId)
          .sort((a, b) =>
            orderBy.createdAt === "desc"
              ? b.createdAt.getTime() - a.createdAt.getTime()
              : a.createdAt.getTime() - b.createdAt.getTime()
          )
          .map(hydrateComment);
      },
      async findFirst({ where }) {
        const found = state.comments.find(
          (c) => c.id === where.id && c.documentId === where.documentId
        );
        return found ? hydrateComment(found) : null;
      },
      async create({ data }) {
        const now = new Date(Date.now() + commentSeq);
        const created: DocumentCommentRecord = {
          id: `comment_test_${commentSeq++}`,
          documentId: data.documentId,
          authorId: data.authorId,
          type: data.type,
          status: data.status,
          body: data.body,
          quotedText: data.quotedText ?? null,
          suggestedText: data.suggestedText ?? null,
          createdAt: now,
          updatedAt: now,
        };
        state.comments.push(created);
        return hydrateComment(created);
      },
      async update({ where, data }) {
        const found = state.comments.find((c) => c.id === where.id);
        if (!found) throw new Error("Comment not found");
        found.status = data.status;
        found.updatedAt = new Date();
        return hydrateComment(found);
      },
      async delete({ where }) {
        const idx = state.comments.findIndex((c) => c.id === where.id);
        if (idx === -1) throw new Error("Comment not found");
        const [removed] = state.comments.splice(idx, 1);
        return removed;
      },
      async count({ where }) {
        return state.comments.filter(
          (c) => c.documentId === where.documentId && c.status === where.status
        ).length;
      },
    },
    documentPresence: {
      async upsert({ where, update, create }) {
        const { documentId, userId } = where.documentId_userId;
        const found = state.presences.find(
          (p) => p.documentId === documentId && p.userId === userId
        );
        if (found) {
          found.isTyping = update.isTyping;
          found.lastSeenAt = update.lastSeenAt;
          return { ...found };
        }
        const created: DocumentPresenceRecord = {
          id: `presence_test_${presenceSeq++}`,
          documentId: create.documentId,
          userId: create.userId,
          isTyping: create.isTyping,
          lastSeenAt: create.lastSeenAt,
        };
        state.presences.push(created);
        return { ...created };
      },
      async findMany({ where, orderBy }) {
        return state.presences
          .filter(
            (p) =>
              p.documentId === where.documentId &&
              p.lastSeenAt.getTime() >= where.lastSeenAt.gte.getTime()
          )
          .sort((a, b) =>
            orderBy.lastSeenAt === "desc"
              ? b.lastSeenAt.getTime() - a.lastSeenAt.getTime()
              : a.lastSeenAt.getTime() - b.lastSeenAt.getTime()
          )
          .map(hydratePresence);
      },
    },
  };

  return { db, state };
}
