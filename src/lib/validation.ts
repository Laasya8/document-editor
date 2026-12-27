import { z } from "zod";
import {
  DEFAULT_DOCUMENT_TITLE,
  MAX_COMMENT_BODY_LENGTH,
  MAX_DOCUMENT_CONTENT_LENGTH,
  MAX_DOCUMENT_TITLE_LENGTH,
  MAX_QUOTED_TEXT_LENGTH,
  MAX_VERSION_LABEL_LENGTH,
} from "./constants";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
});

export const switchUserSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required"),
});

export const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title cannot be empty")
    .max(MAX_DOCUMENT_TITLE_LENGTH, `Title must be ${MAX_DOCUMENT_TITLE_LENGTH} characters or less`)
    .optional()
    .default(DEFAULT_DOCUMENT_TITLE),
  content: z
    .string()
    .max(MAX_DOCUMENT_CONTENT_LENGTH, "Document content exceeds the maximum size")
    .optional()
    .default("<p></p>"),
});

export const updateDocumentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title cannot be empty")
      .max(MAX_DOCUMENT_TITLE_LENGTH, `Title must be ${MAX_DOCUMENT_TITLE_LENGTH} characters or less`)
      .optional(),
    content: z
      .string()
      .max(MAX_DOCUMENT_CONTENT_LENGTH, "Document content exceeds the maximum size")
      .optional(),
    saveSource: z.enum(["autosave", "manual"]).optional().default("autosave"),
  })
  .refine((data) => data.title !== undefined || data.content !== undefined, {
    message: "Provide at least a title or content to update",
  });

export const createVersionSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Version name cannot be empty")
    .max(MAX_VERSION_LABEL_LENGTH, `Version name must be ${MAX_VERSION_LABEL_LENGTH} characters or less`)
    .optional(),
});

export const shareRoleSchema = z.enum(["EDITOR", "VIEWER"]);

export const createShareSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  role: shareRoleSchema,
});

export const updateShareSchema = z.object({
  role: shareRoleSchema,
});

export const documentListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
});

export const createCommentSchema = z
  .object({
    type: z.enum(["COMMENT", "SUGGESTION"]).optional().default("COMMENT"),
    body: z
      .string()
      .trim()
      .min(1, "Comment cannot be empty")
      .max(MAX_COMMENT_BODY_LENGTH, `Comment must be ${MAX_COMMENT_BODY_LENGTH} characters or less`),
    quotedText: z
      .string()
      .trim()
      .max(MAX_QUOTED_TEXT_LENGTH)
      .optional(),
    suggestedText: z
      .string()
      .trim()
      .max(MAX_QUOTED_TEXT_LENGTH)
      .optional(),
  })
  .refine(
    (data) =>
      data.type !== "SUGGESTION" ||
      (typeof data.suggestedText === "string" && data.suggestedText.length > 0),
    {
      message: "Provide suggested replacement text",
      path: ["suggestedText"],
    }
  );

export const updateCommentStatusSchema = z.object({
  action: z.enum(["resolve", "reopen", "accept", "reject"]),
});

export const presenceHeartbeatSchema = z.object({
  isTyping: z.boolean().optional().default(false),
});
