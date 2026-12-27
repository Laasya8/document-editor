export const SESSION_COOKIE_NAME = "ajaia_session_user_id";

export const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_FILE_SIZE_LABEL = "2 MB";

export const ALLOWED_FILE_EXTENSIONS = [".txt", ".md", ".docx"] as const;
export type AllowedFileExtension = (typeof ALLOWED_FILE_EXTENSIONS)[number];

export const ALLOWED_MIME_TYPES = new Set([
  "text/plain",
  "text/markdown",
  "text/x-markdown",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/octet-stream", // Some browsers send this for .md or .docx
  "",
]);

export const DEMO_USER_EMAILS = [
  "alice@ajaia.dev",
  "bob@ajaia.dev",
  "carol@ajaia.dev",
] as const;

export const MAX_DOCUMENT_TITLE_LENGTH = 200;
export const MAX_DOCUMENT_CONTENT_LENGTH = 500_000;
export const MAX_VERSION_LABEL_LENGTH = 80;
export const MAX_COMMENT_BODY_LENGTH = 2000;
export const MAX_QUOTED_TEXT_LENGTH = 500;
export const PRESENCE_ACTIVE_WINDOW_MS = 25_000; // 25 seconds
export const AUTOSAVE_SNAPSHOT_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes
export const MAX_VERSIONS_LISTED = 50;
export const DEFAULT_DOCUMENT_TITLE = "Untitled Document";
export const DEFAULT_DOCUMENT_CONTENT = "<p></p>";
