import { describe, expect, it } from "vitest";
import { AUTOSAVE_SNAPSHOT_INTERVAL_MS } from "@/lib/constants";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  createDocument,
  updateDocumentForUser,
} from "@/lib/services/document.service";
import { grantOrUpdateShare } from "@/lib/services/share.service";
import {
  createNamedVersion,
  listDocumentVersions,
  maybeRecordVersionSnapshot,
  restoreDocumentVersion,
} from "@/lib/services/version.service";
import { createMockDb } from "./helpers/mock-db";

describe("version.service — Version History & Restore", () => {
  it("records an initial version on document creation", async () => {
    const { db } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Spec v1", content: "<p>Initial draft</p>" },
      db
    );

    const versions = await listDocumentVersions("user_alice", doc.id, db);
    expect(versions).toHaveLength(1);
    expect(versions[0]?.label).toBe("Initial version");
    expect(versions[0]?.title).toBe("Spec v1");
    expect(versions[0]?.savedBy.email).toBe("alice@ajaia.dev");
  });

  it("rolls same-author autosaves in-place without overwriting labeled checkpoints", async () => {
    const { db, state } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Draft", content: "<p>v1</p>" },
      db
    );

    // First autosave after labeled "Initial version" creates a new rolling snapshot
    await updateDocumentForUser(
      "user_alice",
      doc.id,
      { content: "<p>v2 autosaved</p>", saveSource: "autosave" },
      db
    );
    expect(state.versions).toHaveLength(2);
    expect(state.versions[0]?.label).toBe("Initial version");
    expect(state.versions[1]?.label).toBeNull();
    expect(state.versions[1]?.content).toBe("<p>v2 autosaved</p>");

    // Second autosave by same author within the interval updates that rolling snapshot in-place
    await updateDocumentForUser(
      "user_alice",
      doc.id,
      { content: "<p>v2.1 autosaved</p>", saveSource: "autosave" },
      db
    );
    expect(state.versions).toHaveLength(2);
    expect(state.versions[1]?.content).toBe("<p>v2.1 autosaved</p>");

    // Manual save forces a protected labeled snapshot even inside the interval
    await updateDocumentForUser(
      "user_alice",
      doc.id,
      { content: "<p>v3 manual</p>", saveSource: "manual" },
      db
    );
    expect(state.versions).toHaveLength(3);
    expect(state.versions[2]?.label).toBe("Manual save");

    // Autosave after the interval elapses records a fresh rolling checkpoint
    const future = new Date(
      state.versions[2]!.createdAt.getTime() + AUTOSAVE_SNAPSHOT_INTERVAL_MS + 1000
    );
    const snapshot = await maybeRecordVersionSnapshot(
      {
        documentId: doc.id,
        title: "Draft",
        content: "<p>v4 autosaved later</p>",
        savedById: "user_alice",
        now: future,
      },
      db
    );
    expect(snapshot).not.toBeNull();
    expect(state.versions).toHaveLength(4);
  });

  it("always creates a new snapshot immediately when another user edits", async () => {
    const { db } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Collab Doc", content: "<p>Alice start</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "bob@ajaia.dev", "EDITOR", db);

    // Alice autosaves
    await updateDocumentForUser(
      "user_alice",
      doc.id,
      { content: "<p>Alice edit</p>", saveSource: "autosave" },
      db
    );

    // Bob immediately edits seconds later — must create Bob's own snapshot
    await updateDocumentForUser(
      "user_bob",
      doc.id,
      { content: "<p>Bob edit</p>", saveSource: "autosave" },
      db
    );

    // Alice edits again seconds later — must create Alice's own new snapshot
    await updateDocumentForUser(
      "user_alice",
      doc.id,
      { content: "<p>Alice follow-up</p>", saveSource: "autosave" },
      db
    );

    const versions = await listDocumentVersions("user_alice", doc.id, db);
    expect(versions).toHaveLength(4);
    expect(versions[0]?.savedBy.email).toBe("alice@ajaia.dev");
    expect(versions[0]?.content).toBe("<p>Alice follow-up</p>");
    expect(versions[1]?.savedBy.email).toBe("bob@ajaia.dev");
    expect(versions[1]?.content).toBe("<p>Bob edit</p>");
    expect(versions[2]?.savedBy.email).toBe("alice@ajaia.dev");
    expect(versions[2]?.content).toBe("<p>Alice edit</p>");
    expect(versions[3]?.label).toBe("Initial version");
  });

  it("restores an older version safely with a 'Before restore' checkpoint", async () => {
    const { db } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Launch Plan", content: "<p>Original content</p>" },
      db
    );
    const [initial] = await listDocumentVersions("user_alice", doc.id, db);

    await updateDocumentForUser(
      "user_alice",
      doc.id,
      { title: "Launch Plan Revised", content: "<p>Latest edits</p>", saveSource: "autosave" },
      db
    );

    const restored = await restoreDocumentVersion(
      "user_alice",
      doc.id,
      initial!.id,
      db
    );

    expect(restored.document.title).toBe("Launch Plan");
    expect(restored.document.content).toBe("<p>Original content</p>");

    const labels = restored.versions.map((v) => v.label);
    expect(labels).toContain("Before restore");
    expect(labels.some((label) => label?.startsWith("Restored"))).toBe(true);
  });

  it("enforces role-based access control on versions", async () => {
    const { db } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Policy", content: "<p>v1</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "bob@ajaia.dev", "EDITOR", db);
    await grantOrUpdateShare("user_alice", doc.id, "carol@ajaia.dev", "VIEWER", db);

    const [initial] = await listDocumentVersions("user_alice", doc.id, db);

    // Editor can save named version & list
    const named = await createNamedVersion("user_bob", doc.id, "Bob checkpoint", db);
    expect(named.label).toBe("Bob checkpoint");

    // Viewer can read history, cannot create or restore
    const viewerList = await listDocumentVersions("user_carol", doc.id, db);
    expect(viewerList.length).toBeGreaterThanOrEqual(2);

    await expect(
      createNamedVersion("user_carol", doc.id, "Nope", db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      restoreDocumentVersion("user_carol", doc.id, initial!.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Unrelated user cannot even read history
    const otherDoc = await createDocument(
      "user_bob",
      { title: "Bob Secret", content: "<p>Secret</p>" },
      db
    );
    await expect(
      listDocumentVersions("user_carol", otherDoc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Cross-document version mismatch returns 404
    await expect(
      restoreDocumentVersion("user_alice", doc.id, "ver_nonexistent", db)
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
