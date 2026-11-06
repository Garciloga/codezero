-- holiday_calendars(id) is a single-column foreign key; tenant-leading index does not cover it.
create index if not exists leave_holiday_revision_calendar_fk_idx
 on public.leave_holiday_calendar_revisions(calendar_id);
