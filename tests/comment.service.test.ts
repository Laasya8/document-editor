import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/errors";
import {
  createDocumentComment,
  deleteDocumentComment,
  listDocumentComments,
  updateDocumentCommentStatus,
} from "@/lib/services/comment.service";
import {
  createDocument,
  getDocumentForUser,
} from "@/lib/services/document.service";
import { grantOrUpdateShare } from "@/lib/services/share.service";
import { createMockDb } from "./helpers/mock-db";

describe("comment.service — Comments & Suggestion Mode", () => {
  it("allows viewers to post comments/suggestions and owners to accept & apply them", async () => {
    const { db, state } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Release Note", content: "<p>Ship on Friday morning.</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "carol@ajaia.dev", "VIEWER", db);

    const suggestion = await createDocumentComment(
      "user_carol",
      doc.id,
      {
        type: "SUGGESTION",
        quotedText: "Friday morning",
        suggestedText: "Monday afternoon",
        body: "Gives QA extra buffer time",
      },
      db
    );

    expect(suggestion.type).toBe("SUGGESTION");
    expect(suggestion.status).toBe("OPEN");

    // Viewer cannot accept their own suggestion
    await expect(
      updateDocumentCommentStatus("user_carol", doc.id, suggestion.id, "accept", db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Owner accepts suggestion -> updates document content & saves version snapshot
    const result = await updateDocumentCommentStatus(
      "user_alice",
      doc.id,
      suggestion.id,
      "accept",
      db
    );
    expect(result.applied).toBe(true);
    expect(result.comment.status).toBe("ACCEPTED");
    expect(result.updatedContent).toContain("Monday afternoon");

    const updated = await getDocumentForUser("user_alice", doc.id, db);
    expect(updated.content).toContain("Monday afternoon");
    expect(state.versions.some((v) => v.label === "Accepted suggestion")).toBe(true);
  });

  it("supports resolving, reopening, and author/owner-only deletion", async () => {
    const { db } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Notes", content: "<p>Hello team</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "bob@ajaia.dev", "EDITOR", db);
    await grantOrUpdateShare("user_alice", doc.id, "carol@ajaia.dev", "VIEWER", db);

    const comment = await createDocumentComment(
      "user_carol",
      doc.id,
      { body: "Please clarify timeline" },
      db
    );

    const resolved = await updateDocumentCommentStatus(
      "user_bob",
      doc.id,
      comment.id,
      "resolve",
      db
    );
    expect(resolved.comment.status).toBe("RESOLVED");

    const reopened = await updateDocumentCommentStatus(
      "user_bob",
      doc.id,
      comment.id,
      "reopen",
      db
    );
    expect(reopened.comment.status).toBe("OPEN");

    // Bob (editor, not author, not owner) cannot delete Carol's comment
    await expect(
      deleteDocumentComment("user_bob", doc.id, comment.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Owner can delete any comment
    const deleted = await deleteDocumentComment("user_alice", doc.id, comment.id, db);
    expect(deleted.deletedId).toBe(comment.id);

    const remaining = await listDocumentComments("user_alice", doc.id, db);
    expect(remaining).toHaveLength(0);
  });
});
