import test from "node:test";
import assert from "node:assert/strict";
import { attendanceWindowForPartialLeave } from "../lib/time-tracking/leave-attendance-window.ts";

const shift = { id: "shift-1", startUtc: "2026-11-12T09:00:00Z", endUtc: "2026-11-12T17:00:00Z", expectedBreakMinutes: 0 };
const leave = (from, to) => ({ startUtc: `2026-11-12T${from}:00Z`, endUtc: `2026-11-12T${to}:00Z` });
const window = (intervals) => attendanceWindowForPartialLeave(shift, intervals);

test("unsorted adjacent start absences delay the start until all approved leave ends", () => {
  const actual = window([leave("10:00", "11:00"), leave("09:00", "10:00")]);
  assert.equal(actual.startUtc, "2026-11-12T11:00:00.000Z");
  assert.equal(Date.parse(actual.endUtc), Date.parse(shift.endUtc));
});
test("overlapping and adjacent end absences shorten shift regardless of order", () => {
  const actual = window([leave("16:00", "17:00"), leave("15:00", "16:15")]);
  assert.equal(Date.parse(actual.startUtc), Date.parse(shift.startUtc));
  assert.equal(actual.endUtc, "2026-11-12T15:00:00.000Z");
});
test("approved leave at both edges preserves only the intermediate attendance window", () => {
  const actual = window([leave("16:00", "17:00"), leave("09:00", "10:00"), leave("10:00", "11:00"), leave("15:00", "16:00")]);
  assert.equal(actual.startUtc, "2026-11-12T11:00:00.000Z");
  assert.equal(actual.endUtc, "2026-11-12T15:00:00.000Z");
});
test("fully covered shift has no attendance window or false late alert", () => {
  assert.equal(window([leave("13:00", "17:00"), leave("09:00", "13:00")]), null);
});
test("interior leave is left to reconciliation; original schedule remains unchanged", () => {
  assert.equal(window([leave("11:00", "13:00")]), shift);
  assert.equal(window([]), shift);
  assert.equal(attendanceWindowForPartialLeave(null, [leave("09:00", "10:00")]), null);
});
test("intervals outside the shift are ignored after safe clipping", () => {
  assert.equal(window([leave("08:00", "09:00")]), shift);
  assert.equal(window([leave("08:00", "10:00")]).startUtc, "2026-11-12T10:00:00.000Z");
});
test("invalid coverage intervals fail closed instead of creating unjustified attendance marks", () => {
  assert.throws(() => window([{ startUtc: "nope", endUtc: "2026-11-12T12:00:00Z" }]), /LEAVE_COVERAGE_INTERVAL_INVALID/);
  assert.throws(() => window([leave("15:00", "14:00")]), /LEAVE_COVERAGE_INTERVAL_INVALID/);
});

test("permuting all approved intervals never changes the remaining shift window", () => {
  const pieces = [leave("09:00", "10:00"), leave("10:00", "11:00"), leave("12:00", "13:00"), leave("15:00", "16:00"), leave("16:00", "17:00")];
  let checked = 0;
  function verify(rest, ordered = []) {
    if (!rest.length) {
      const actual = window(ordered);
      assert.equal(actual.startUtc, "2026-11-12T11:00:00.000Z");
      assert.equal(actual.endUtc, "2026-11-12T15:00:00.000Z");
      checked++;
      return;
    }
    for (let i = 0; i < rest.length; i++) {
      verify([...rest.slice(0, i), ...rest.slice(i + 1)], [...ordered, rest[i]]);
    }
  }
  verify(pieces);
  assert.equal(checked, 120);
});
