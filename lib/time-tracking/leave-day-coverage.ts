/** Decision helper for previously authenticated, tenant-scoped APPROVED leave requests. */
export type ApprovedLeaveDayRow = {
  start_day_portion: string;
  end_day_portion: string;
  requested_hours_per_day: number | null;
  excluded_dates_breakdown: unknown;
};

/**
 * Full-day PTO suppresses proactive no-show/late alerts on a scheduled workday.
 * Excluded holidays/rest dates do not suppress attendance requirements.
 * Reject malformed evidence rather than assuming a full-day absence.
 */
export function isApprovedFullDayLeaveOnDate(rows: ApprovedLeaveDayRow[], localDate: string): boolean {
  let covered = false;
  for (const row of rows) {
    if (
      row.start_day_portion !== "FULL_DAY" ||
      row.end_day_portion !== "FULL_DAY" ||
      row.requested_hours_per_day !== null
    ) continue;
    const excluded = row.excluded_dates_breakdown;
    if (excluded !== null && !Array.isArray(excluded)) {
      throw new Error("LEAVE_EXCLUDED_DATES_INVALID");
    }
    const excludedDates = (excluded ?? []) as unknown[];
    for (const item of excludedDates) {
      if (!item || typeof item !== "object" || typeof (item as {date?: unknown}).date !== "string") {
        throw new Error("LEAVE_EXCLUDED_DATES_INVALID");
      }
    }
    if (!excludedDates.some(item => (item as { date: string }).date === localDate)) covered = true;
  }
  return covered;
}
