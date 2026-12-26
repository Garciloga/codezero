import type { ScheduledShift } from "./types.ts";

export type ApprovedPartialLeaveInterval = { startUtc: string; endUtc: string };

/**
 * A single status window can represent contiguous leave at the beginning and
 * end of a scheduled shift. Interior leave is reconciled separately against
 * actual clock-in sessions and must never change the stored shift itself.
 *
 * Normalize intervals before trimming: PostgREST does not guarantee ordering,
 * and two adjacent approved intervals may collectively cover a shift edge.
 */
export function attendanceWindowForPartialLeave(
  shift: ScheduledShift | null,
  intervals: ApprovedPartialLeaveInterval[],
): ScheduledShift | null {
  if (!shift || intervals.length === 0) return shift;
  const start = Date.parse(shift.startUtc);
  const end = Date.parse(shift.endUtc);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error("LEAVE_SHIFT_WINDOW_INVALID");
  }
  const clipped: Array<{ start: number; end: number }> = [];
  for (const interval of intervals) {
    const from = Date.parse(interval.startUtc);
    const to = Date.parse(interval.endUtc);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
      throw new Error("LEAVE_COVERAGE_INTERVAL_INVALID");
    }
    const fromInShift = Math.max(start, from);
    const toInShift = Math.min(end, to);
    if (toInShift > fromInShift) clipped.push({ start: fromInShift, end: toInShift });
  }
  if (!clipped.length) return shift;
  clipped.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: typeof clipped = [];
  for (const interval of clipped) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end);
    } else {
      merged.push({ ...interval });
    }
  }
  let remainingStart = start;
  let remainingEnd = end;
  if (merged[0].start === start) remainingStart = merged[0].end;
  const last = merged[merged.length - 1];
  if (last.end === end) remainingEnd = last.start;
  // No working minutes remain: suppress 'late for shift' without changing the
  // original scheduled shift or the approved leave/ledger records.
  if (remainingStart >= remainingEnd) return null;
  if (remainingStart === start && remainingEnd === end) return shift;
  return {
    ...shift,
    startUtc: new Date(remainingStart).toISOString(),
    endUtc: new Date(remainingEnd).toISOString(),
  };
}
