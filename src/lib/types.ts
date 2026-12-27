export type ShareRoleValue = "EDITOR" | "VIEWER";
export type DocumentAccessRole = "OWNER" | ShareRoleValue;

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
}

export interface DocumentShareView {
  id: string;
  documentId: string;
  userId: string;
  role: ShareRoleValue;
  createdAt: string;
  updatedAt: string;
  user: UserSummary;
}

export interface DocumentListItem {
  id: string;
  title: string;
  ownerId: string;
  owner: UserSummary;
  role: DocumentAccessRole;
  shareCount: number;
  sharedWith?: UserSummary[];
  updatedAt: string;
  createdAt: string;
  excerpt: string;
}

export interface DocumentDetail extends DocumentListItem {
  content: string;
  shares: DocumentShareView[];
}

export interface DocumentVersionView {
  id: string;
  documentId: string;
  title: string;
  content: string;
  label: string | null;
  createdAt: string;
  savedBy: UserSummary;
}

export type CommentTypeValue = "COMMENT" | "SUGGESTION";
export type CommentStatusValue = "OPEN" | "RESOLVED" | "ACCEPTED" | "REJECTED";

export interface DocumentCommentView {
  id: string;
  documentId: string;
  type: CommentTypeValue;
  status: CommentStatusValue;
  body: string;
  quotedText: string | null;
  suggestedText: string | null;
  createdAt: string;
  updatedAt: string;
  author: UserSummary;
}

export interface DocumentPresenceView {
  user: UserSummary;
  isTyping: boolean;
  lastSeenAt: string;
}
