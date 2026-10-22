import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { actionCenter, isActionable } from "../lib/action-center.mjs";

const n = (id, type, at, read = false) => ({ id, type, title: id, href: "/", at, read });
const notices = [
  n("news:1", "news", "2026-10-20"),
  n("assignment:o:a", "assignment", "2026-10-10"),
  n("assignment:o:b:due", "assignment", "2026-10-15"),
  n("review:9", "review", "2026-10-11"),
  n("review-pending:s:1", "review", "2026-10-12"),
  n("ticket:1", "ticket", "2026-10-13", true),
  n("invitation:1", "invitation", "2026-10-14"),
];

test("only unread work the user must act on is a task", () => {
  assert.equal(isActionable(notices[3]), false);
  assert.equal(isActionable(notices[4]), true);
  assert.equal(isActionable(notices[5]), false);
  assert.equal(isActionable(null), false);
});

test("due-soon first, then oldest; every notice lands in exactly one view", () => {
  const c = actionCenter(notices);
  assert.deepEqual(c.todo.map((x) => x.id), ["assignment:o:b:due", "assignment:o:a", "review-pending:s:1", "invitation:1"]);
  assert.equal(c.counts.todo + c.counts.avisos, notices.length);
  assert.equal(actionCenter(notices, "todos").items.length, notices.length);
  assert.equal(actionCenter(notices, "x").view, "todo");
});

test("page reuses loadNotices instead of new sources", () => {
  const page = readFileSync(new URL("../app/notifications/page.tsx", import.meta.url), "utf8");
  assert.match(page, /loadNotices\(\)/);
  assert.match(page, /actionCenter\(d\.notices/);
  assert.doesNotMatch(page, /\.from\(/);
});
