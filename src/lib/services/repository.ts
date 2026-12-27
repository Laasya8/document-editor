import type {
  CommentStatusValue,
  CommentTypeValue,
  ShareRoleValue,
} from "@/lib/types";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  createdAt: Date;
}

export interface DocumentRecord {
  id: string;
  title: string;
  content: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ShareRecord {
  id: string;
  documentId: string;
  userId: string;
  role: ShareRoleValue;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentWithRelations extends DocumentRecord {
  owner: UserRecord;
  shares: Array<ShareRecord & { user: UserRecord }>;
}

export interface ShareWithUser extends ShareRecord {
  user: UserRecord;
}

export interface DocumentVersionRecord {
  id: string;
  documentId: string;
  title: string;
  content: string;
  savedById: string;
  label: string | null;
  createdAt: Date;
}

export interface DocumentVersionWithUser extends DocumentVersionRecord {
  savedBy: UserRecord;
}

export interface DocumentCommentRecord {
  id: string;
  documentId: string;
  authorId: string;
  type: CommentTypeValue;
  status: CommentStatusValue;
  body: string;
  quotedText: string | null;
  suggestedText: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentCommentWithAuthor extends DocumentCommentRecord {
  author: UserRecord;
}

export interface DocumentPresenceRecord {
  id: string;
  documentId: string;
  userId: string;
  isTyping: boolean;
  lastSeenAt: Date;
}

export interface DocumentPresenceWithUser extends DocumentPresenceRecord {
  user: UserRecord;
}

export interface AppDb {
  user: {
    findUnique(args: {
      where: { id: string } | { email: string };
    }): Promise<UserRecord | null>;
    findMany(args?: {
      orderBy?: { name?: "asc" | "desc"; email?: "asc" | "desc" };
    }): Promise<UserRecord[]>;
  };
  document: {
    findMany(args: {
      where: {
        OR?: Array<
          | { ownerId: string }
          | { shares: { some: { userId: string } } }
        >;
      };
      include: {
        owner: true;
        shares: {
          include: { user: true };
          orderBy?: { createdAt: "asc" | "desc" };
        };
      };
      orderBy?: { updatedAt: "asc" | "desc" };
    }): Promise<DocumentWithRelations[]>;
    findUnique(args: {
      where: { id: string };
      include: {
        owner: true;
        shares: {
          include: { user: true };
          orderBy?: { createdAt: "asc" | "desc" };
        };
      };
    }): Promise<DocumentWithRelations | null>;
    create(args: {
      data: {
        title: string;
        content: string;
        ownerId: string;
      };
      include: {
        owner: true;
        shares: {
          include: { user: true };
          orderBy?: { createdAt: "asc" | "desc" };
        };
      };
    }): Promise<DocumentWithRelations>;
    update(args: {
      where: { id: string };
      data: {
        title?: string;
        content?: string;
      };
      include: {
        owner: true;
        shares: {
          include: { user: true };
          orderBy?: { createdAt: "asc" | "desc" };
        };
      };
    }): Promise<DocumentWithRelations>;
    delete(args: { where: { id: string } }): Promise<DocumentRecord>;
  };
  documentShare: {
    findUnique(args: {
      where: { documentId_userId: { documentId: string; userId: string } };
      include?: { user: true };
    }): Promise<ShareWithUser | ShareRecord | null>;
    findMany(args: {
      where: { documentId: string };
      include: { user: true };
      orderBy?: { createdAt: "asc" | "desc" };
    }): Promise<ShareWithUser[]>;
    upsert(args: {
      where: { documentId_userId: { documentId: string; userId: string } };
      update: { role: ShareRoleValue; createdById: string };
      create: {
        documentId: string;
        userId: string;
        role: ShareRoleValue;
        createdById: string;
      };
      include: { user: true };
    }): Promise<ShareWithUser>;
    update(args: {
      where: { documentId_userId: { documentId: string; userId: string } };
      data: { role: ShareRoleValue };
      include: { user: true };
    }): Promise<ShareWithUser>;
    delete(args: {
      where: { documentId_userId: { documentId: string; userId: string } };
    }): Promise<ShareRecord>;
  };
  documentVersion: {
    findMany(args: {
      where: { documentId: string };
      include: { savedBy: true };
      orderBy: { createdAt: "asc" | "desc" };
      take?: number;
    }): Promise<DocumentVersionWithUser[]>;
    findFirst(args: {
      where: { documentId: string; id?: string };
      include?: { savedBy: true };
      orderBy?: { createdAt: "asc" | "desc" };
    }): Promise<DocumentVersionWithUser | DocumentVersionRecord | null>;
    create(args: {
      data: {
        documentId: string;
        title: string;
        content: string;
        savedById: string;
        label?: string | null;
      };
      include: { savedBy: true };
    }): Promise<DocumentVersionWithUser>;
    update(args: {
      where: { id: string };
      data: {
        title?: string;
        content?: string;
        createdAt?: Date;
      };
      include: { savedBy: true };
    }): Promise<DocumentVersionWithUser>;
  };
  documentComment: {
    findMany(args: {
      where: { documentId: string };
      include: { author: true };
      orderBy: { createdAt: "asc" | "desc" };
    }): Promise<DocumentCommentWithAuthor[]>;
    findFirst(args: {
      where: { id: string; documentId: string };
      include: { author: true };
    }): Promise<DocumentCommentWithAuthor | null>;
    create(args: {
      data: {
        documentId: string;
        authorId: string;
        type: CommentTypeValue;
        status: CommentStatusValue;
        body: string;
        quotedText?: string | null;
        suggestedText?: string | null;
      };
      include: { author: true };
    }): Promise<DocumentCommentWithAuthor>;
    update(args: {
      where: { id: string };
      data: { status: CommentStatusValue };
      include: { author: true };
    }): Promise<DocumentCommentWithAuthor>;
    delete(args: { where: { id: string } }): Promise<DocumentCommentRecord>;
    count(args: {
      where: { documentId: string; status: CommentStatusValue };
    }): Promise<number>;
  };
  documentPresence: {
    upsert(args: {
      where: { documentId_userId: { documentId: string; userId: string } };
      update: { isTyping: boolean; lastSeenAt: Date };
      create: {
        documentId: string;
        userId: string;
        isTyping: boolean;
        lastSeenAt: Date;
      };
    }): Promise<DocumentPresenceRecord>;
    findMany(args: {
      where: { documentId: string; lastSeenAt: { gte: Date } };
      include: { user: true };
      orderBy: { lastSeenAt: "asc" | "desc" };
    }): Promise<DocumentPresenceWithUser[]>;
  };
}
