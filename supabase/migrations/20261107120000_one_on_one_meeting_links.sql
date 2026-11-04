-- Additive; preserves original participant-only RLS and all existing sessions.
-- A meeting link is metadata of the private 1:1, not a public calendar event.
alter table public.suite_one_on_ones
 add column if not exists meeting_url text not null default '';
alter table public.suite_one_on_ones
 add constraint suite_one_on_ones_meeting_url_size check (char_length(meeting_url)<=3000);
comment on column public.suite_one_on_ones.meeting_url is
 'External HTTPS meeting link supplied by a participant; accessible only through the existing participant RLS.';
