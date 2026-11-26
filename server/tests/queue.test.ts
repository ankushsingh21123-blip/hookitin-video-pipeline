import { describe, expect, it } from "vitest";
import { createReview, isOverdue, revisionCount, transitionReview } from "../src/queue.js";

describe("review queue", () => {
  it("starts as a draft with no revisions", () => {
    const item = createReview("brief-1", "creator");
    expect(item.status).toBe("draft");
    expect(item.revisions).toEqual([]);
    expect(revisionCount(item)).toBe(0);
  });

  it("walks the happy path draft -> in-review -> approved -> published", () => {
    let item = createReview("brief-1");
    item = transitionReview(item, "in-review", "creator");
    expect(item.status).toBe("in-review");
    item = transitionReview(item, "approved", "reviewer");
    expect(item.status).toBe("approved");
    item = transitionReview(item, "published", "reviewer");
    expect(item.status).toBe("published");
  });

  it("rejects illegal transitions", () => {
    const item = createReview("brief-1");
    expect(() => transitionReview(item, "approved", "reviewer")).toThrow(/Cannot move/);
    const published = transitionReview(
      transitionReview(transitionReview(item, "in-review", "c"), "approved", "r"),
      "published",
      "r",
    );
    expect(() => transitionReview(published, "in-review", "r")).toThrow(/Cannot move/);
  });

  it("records revision rounds when changes are requested", () => {
    let item = createReview("brief-1");
    item = transitionReview(item, "in-review", "creator");
    item = transitionReview(item, "changes-requested", "reviewer", "Hook is weak", ["Rewrite the hook"]);
    expect(revisionCount(item)).toBe(1);
    expect(item.revisions[0].round).toBe(1);
    expect(item.revisions[0].note).toBe("Hook is weak");
    item = transitionReview(item, "in-review", "creator");
    item = transitionReview(item, "changes-requested", "reviewer", "Caption too long", ["Trim caption"]);
    expect(item.revisions[1].round).toBe(2);
  });

  it("requires a note when requesting changes", () => {
    let item = createReview("brief-1");
    item = transitionReview(item, "in-review", "creator");
    expect(() => transitionReview(item, "changes-requested", "reviewer", "  ")).toThrow(/requires a note/);
  });

  it("flags stale in-review items as overdue", () => {
    const old = { ...createReview("brief-1"), status: "in-review" as const, updatedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() };
    expect(isOverdue(old)).toBe(true);
    const fresh = { ...createReview("brief-2"), status: "in-review" as const, updatedAt: new Date().toISOString() };
    expect(isOverdue(fresh)).toBe(false);
    expect(isOverdue(createReview("brief-3"))).toBe(false);
  });
});
