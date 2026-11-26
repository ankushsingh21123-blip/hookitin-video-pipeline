import type { BriefStatus, ReviewItem, ReviewRevision } from "./types.js";

export const ALLOWED_TRANSITIONS: Record<BriefStatus, BriefStatus[]> = {
  draft: ["in-review"],
  "in-review": ["approved", "changes-requested"],
  "changes-requested": ["in-review"],
  approved: ["published"],
  published: [],
};

export function createReview(briefId: string, assignee = ""): ReviewItem {
  const now = new Date().toISOString();
  return { briefId, status: "draft", assignee, revisions: [], updatedAt: now };
}

/** Move a review item through the pipeline. Returns a new object. */
export function transitionReview(
  item: ReviewItem,
  to: BriefStatus,
  by: string,
  note = "",
  changes: string[] = [],
): ReviewItem {
  const allowed = ALLOWED_TRANSITIONS[item.status];
  if (!allowed.includes(to)) {
    throw new Error(`Cannot move a review from ${item.status} to ${to} (allowed: ${allowed.join(", ") || "none"})`);
  }
  if (to === "changes-requested" && !note.trim()) {
    throw new Error("Requesting changes requires a note explaining what to fix");
  }
  const revisions: ReviewRevision[] = [...item.revisions];
  if (to === "changes-requested") {
    revisions.push({
      round: revisions.length + 1,
      requestedBy: by,
      note: note.trim(),
      changes,
      at: new Date().toISOString(),
    });
  }
  return { ...item, status: to, revisions, updatedAt: new Date().toISOString() };
}

/** A brief sitting in review longer than `hours` is overdue for a decision. */
export function isOverdue(item: ReviewItem, now: Date = new Date(), hours = 48): boolean {
  if (item.status !== "in-review") return false;
  return now.getTime() - new Date(item.updatedAt).getTime() > hours * 3_600_000;
}

export function revisionCount(item: ReviewItem): number {
  return item.revisions.length;
}
