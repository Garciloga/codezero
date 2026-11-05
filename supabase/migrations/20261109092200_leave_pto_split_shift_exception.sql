-- Split shifts need a shift-level review before timecards are eligible for export.
alter type public.tt_exception_type add value if not exists 'LEAVE_SPLIT_SHIFT_REVIEW';
