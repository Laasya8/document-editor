import { describe, expect, it } from "vitest";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  appendContentToDocument,
  createDocument,
  deleteDocumentForUser,
  duplicateDocumentForUser,
  getDocumentForUser,
  listDocumentsForUser,
  updateDocumentForUser,
} from "@/lib/services/document.service";
import { grantOrUpdateShare } from "@/lib/services/share.service";
import { createMockDb } from "./helpers/mock-db";

describe("document.service — CRUD & Access Control", () => {
  it("allows an owner to create, read, update, sanitize, and delete a document", async () => {
    const { db } = createMockDb();

    const created = await createDocument(
      "user_alice",
      {
        title: "Roadmap Draft",
        content: '<h1>Roadmap</h1><p>Safe text</p><script>alert("xss")</script>',
      },
      db
    );

    expect(created.title).toBe("Roadmap Draft");
    expect(created.role).toBe("OWNER");
    expect(created.content).toContain("<h1>Roadmap</h1>");
    expect(created.content).not.toContain("<script>");

    const fetched = await getDocumentForUser("user_alice", created.id, db);
    expect(fetched.id).toBe(created.id);

    const updated = await updateDocumentForUser(
      "user_alice",
      created.id,
      { title: "Roadmap v2", content: "<p><strong>Updated</strong></p>" },
      db
    );
    expect(updated.title).toBe("Roadmap v2");
    expect(updated.content).toBe("<p><strong>Updated</strong></p>");

    const deleted = await deleteDocumentForUser("user_alice", created.id, db);
    expect(deleted.deletedId).toBe(created.id);

    await expect(
      getDocumentForUser("user_alice", created.id, db)
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("separates owned and shared documents and supports title search", async () => {
    const { db } = createMockDb();

    const aliceDoc = await createDocument(
      "user_alice",
      { title: "Launch Plan", content: "<p>Alice doc</p>" },
      db
    );
    await createDocument(
      "user_bob",
      { title: "Bob Private Notes", content: "<p>Bob doc</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", aliceDoc.id, "bob@ajaia.dev", "EDITOR", db);

    const bobListing = await listDocumentsForUser("user_bob", undefined, db);
    expect(bobListing.owned).toHaveLength(1);
    expect(bobListing.owned[0]?.title).toBe("Bob Private Notes");
    expect(bobListing.shared).toHaveLength(1);
    expect(bobListing.shared[0]?.title).toBe("Launch Plan");
    expect(bobListing.shared[0]?.role).toBe("EDITOR");

    const filtered = await listDocumentsForUser("user_bob", "launch", db);
    expect(filtered.owned).toHaveLength(0);
    expect(filtered.shared).toHaveLength(1);
  });

  it("allows an EDITOR to read, update, and import, but blocks delete", async () => {
    const { db } = createMockDb();

    const doc = await createDocument(
      "user_alice",
      { title: "Shared Brief", content: "<p>Initial</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "bob@ajaia.dev", "EDITOR", db);

    const fetched = await getDocumentForUser("user_bob", doc.id, db);
    expect(fetched.role).toBe("EDITOR");
    expect(fetched.shares).toEqual([]); // Only owner receives share management list

    const updated = await updateDocumentForUser(
      "user_bob",
      doc.id,
      { content: "<p>Edited by Bob</p>" },
      db
    );
    expect(updated.content).toBe("<p>Edited by Bob</p>");

    const appended = await appendContentToDocument(
      "user_bob",
      doc.id,
      "<p>Imported appendix</p>",
      "append",
      db
    );
    expect(appended.content).toContain("Edited by Bob");
    expect(appended.content).toContain("Imported appendix");

    await expect(
      deleteDocumentForUser("user_bob", doc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("allows a VIEWER to read, but blocks edit, import, and delete with 403", async () => {
    const { db } = createMockDb();

    const doc = await createDocument(
      "user_alice",
      { title: "Design Spec", content: "<p>Final copy</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "carol@ajaia.dev", "VIEWER", db);

    const fetched = await getDocumentForUser("user_carol", doc.id, db);
    expect(fetched.role).toBe("VIEWER");

    await expect(
      updateDocumentForUser("user_carol", doc.id, { title: "Hacked" }, db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      appendContentToDocument("user_carol", doc.id, "<p>Sneaky</p>", "append", db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      deleteDocumentForUser("user_carol", doc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("blocks unrelated users from reading, updating, or deleting a document", async () => {
    const { db } = createMockDb();

    const doc = await createDocument(
      "user_alice",
      { title: "Confidential", content: "<p>Top secret</p>" },
      db
    );

    await expect(
      getDocumentForUser("user_carol", doc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      updateDocumentForUser("user_carol", doc.id, { content: "<p>No</p>" }, db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      deleteDocumentForUser("user_carol", doc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("allows viewers and owners to duplicate a document and preserves highlight/alignment", async () => {
    const { db } = createMockDb();

    const doc = await createDocument(
      "user_alice",
      {
        title: "Styled Brief",
        content:
          '<p style="text-align: center"><mark>Important</mark> note</p><p style="text-align: left; color: red">Safe</p>',
      },
      db
    );
    expect(doc.content).toContain("text-align:center");
    expect(doc.content).toContain("<mark>Important</mark>");
    expect(doc.content).not.toContain("color: red");

    await grantOrUpdateShare("user_alice", doc.id, "carol@ajaia.dev", "VIEWER", db);

    const copy = await duplicateDocumentForUser("user_carol", doc.id, db);
    expect(copy.title).toBe("Styled Brief (Copy)");
    expect(copy.ownerId).toBe("user_carol");
    expect(copy.role).toBe("OWNER");
    expect(copy.content).toContain("<mark>Important</mark>");

    await expect(
      duplicateDocumentForUser("user_bob", doc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
