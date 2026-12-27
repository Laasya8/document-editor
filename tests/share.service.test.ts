import { describe, expect, it } from "vitest";
import { BadRequestError, ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  createDocument,
  getDocumentForUser,
} from "@/lib/services/document.service";
import {
  grantOrUpdateShare,
  listDocumentShares,
  revokeShare,
  updateShareRole,
} from "@/lib/services/share.service";
import { createMockDb } from "./helpers/mock-db";

describe("share.service — Sharing & Role Management", () => {
  it("allows owner to grant, update, list, and revoke shares", async () => {
    const { db } = createMockDb();

    const doc = await createDocument(
      "user_alice",
      { title: "Team Plan", content: "<p>Hello</p>" },
      db
    );

    const granted = await grantOrUpdateShare(
      "user_alice",
      doc.id,
      "bob@ajaia.dev",
      "VIEWER",
      db
    );
    expect(granted.role).toBe("VIEWER");
    expect(granted.user.email).toBe("bob@ajaia.dev");

    const updated = await updateShareRole(
      "user_alice",
      doc.id,
      "user_bob",
      "EDITOR",
      db
    );
    expect(updated.role).toBe("EDITOR");

    const list = await listDocumentShares("user_alice", doc.id, db);
    expect(list).toHaveLength(1);
    expect(list[0]?.role).toBe("EDITOR");

    const revoked = await revokeShare("user_alice", doc.id, "user_bob", db);
    expect(revoked.revokedUserId).toBe("user_bob");

    await expect(
      getDocumentForUser("user_bob", doc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("prevents editors, viewers, and unrelated users from managing shares", async () => {
    const { db } = createMockDb();

    const doc = await createDocument(
      "user_alice",
      { title: "Policy Doc", content: "<p>Policy</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "bob@ajaia.dev", "EDITOR", db);

    await expect(
      listDocumentShares("user_bob", doc.id, db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      grantOrUpdateShare("user_bob", doc.id, "carol@ajaia.dev", "VIEWER", db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      updateShareRole("user_bob", doc.id, "user_bob", "VIEWER", db)
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      revokeShare("user_carol", doc.id, "user_bob", db)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects sharing with the owner or a nonexistent user", async () => {
    const { db } = createMockDb();

    const doc = await createDocument(
      "user_alice",
      { title: "Personal", content: "<p>Mine</p>" },
      db
    );

    await expect(
      grantOrUpdateShare("user_alice", doc.id, "alice@ajaia.dev", "EDITOR", db)
    ).rejects.toBeInstanceOf(BadRequestError);

    await expect(
      grantOrUpdateShare("user_alice", doc.id, "nobody@ajaia.dev", "VIEWER", db)
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
