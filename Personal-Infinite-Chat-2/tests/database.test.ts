import { describe, expect, it } from "vitest";
import { Pic2Database } from "@pic2/database";

describe("PIC2 SQLite profile isolation", () => {
  it("persists messages and prevents cross-profile conversation reads", () => {
    const db = new Pic2Database(":memory:");
    const profileA = db.createProfile("Profile A");
    const profileB = db.createProfile("Profile B");
    const conversation = db.createConversation(profileA, "A conversation", "mock-model");
    db.appendMessage(profileA, conversation, "user", "unique searchable phrase");
    db.appendMessage(profileA, conversation, "assistant", "stored answer");

    expect(db.getMessages(profileA, conversation)).toHaveLength(2);
    expect(db.getMessages(profileB, conversation)).toHaveLength(0);
    expect(db.searchMessages(profileA, "searchable").map(message => message.content)).toContain("unique searchable phrase");
    expect(db.searchMessages(profileB, "searchable")).toHaveLength(0);
    db.close();
  });

  it("rejects a Provider Connection belonging to another profile", () => {
    const db = new Pic2Database(":memory:");
    const profileA = db.createProfile("A");
    const profileB = db.createProfile("B");
    const connection = db.createProviderConnection(profileA, "siwc", "A Plus", "os-vault-ref");
    expect(() => db.createConversation(profileB, "wrong owner", "model", connection)).toThrow(/does not belong/);
    db.close();
  });
});
