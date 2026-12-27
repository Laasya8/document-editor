import { describe, expect, it } from "vitest";
import { PRESENCE_ACTIVE_WINDOW_MS } from "@/lib/constants";
import { ForbiddenError } from "@/lib/errors";
import { createDocumentComment } from "@/lib/services/comment.service";
import { createDocument } from "@/lib/services/document.service";
import { heartbeatDocumentPresence } from "@/lib/services/presence.service";
import { grantOrUpdateShare } from "@/lib/services/share.service";
import { createMockDb } from "./helpers/mock-db";

describe("presence.service — Real-Time Collaboration Indicators", () => {
  it("tracks active collaborators, typing state, open comments, and expires stale users", async () => {
    const { db } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Live Doc", content: "<p>Hello</p>" },
      db
    );
    await grantOrUpdateShare("user_alice", doc.id, "bob@ajaia.dev", "EDITOR", db);
    await createDocumentComment("user_bob", doc.id, { body: "Check intro" }, db);

    const t0 = new Date("2026-01-01T10:00:00Z");

    await heartbeatDocumentPresence("user_bob", doc.id, true, db, t0);
    const aliceView = await heartbeatDocumentPresence(
      "user_alice",
      doc.id,
      false,
      db,
      new Date(t0.getTime() + 5000)
    );

    expect(aliceView.activeCollaborators).toHaveLength(1);
    expect(aliceView.activeCollaborators[0]?.user.email).toBe("bob@ajaia.dev");
    expect(aliceView.activeCollaborators[0]?.isTyping).toBe(true);
    expect(aliceView.openCommentCount).toBe(1);

    // After active window expires, Bob drops off automatically
    const later = new Date(t0.getTime() + PRESENCE_ACTIVE_WINDOW_MS + 1000);
    const aliceLater = await heartbeatDocumentPresence(
      "user_alice",
      doc.id,
      false,
      db,
      later
    );
    expect(aliceLater.activeCollaborators).toHaveLength(0);
  });

  it("blocks unrelated users from sending presence heartbeats", async () => {
    const { db } = createMockDb();
    const doc = await createDocument(
      "user_alice",
      { title: "Private", content: "<p>Mine</p>" },
      db
    );

    await expect(
      heartbeatDocumentPresence("user_carol", doc.id, true, db)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
