-- Talent On Demand: entrevistas de perfiles expresamente presentados.
-- Solo el propietario crea; el cliente verificado ve exclusivamente las de su cuenta.
begin;
create table if not exists public.talent_od_interviews (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 profile_id uuid not null,
 owner_user_id uuid not null references auth.users(id),
 provider text not null check (provider in ('google_meet','microsoft_teams','zoom')),
 meeting_url text not null check (char_length(meeting_url) between 18 and 800 and meeting_url like 'https://%'),
 start_at timestamptz not null,
 end_at timestamptz not null,
 status text not null default 'scheduled' check (status in ('scheduled','cancelled','completed')),
 owner_note text not null default '' check(char_length(owner_note)<=800),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint talent_od_interview_time check(end_at > start_at and end_at <= start_at+interval '3 hours'),
 constraint talent_od_interview_request_owner foreign key(request_id,owner_user_id)
  references public.talent_od_requests(id,owner_user_id) on delete restrict,
 constraint talent_od_interview_profile foreign key(request_id,profile_id)
  references public.talent_od_profiles(request_id,id) on delete restrict
);
create index if not exists talent_od_interviews_request_start_idx
 on public.talent_od_interviews(request_id,start_at);
create index if not exists talent_od_interviews_owner_start_idx
 on public.talent_od_interviews(owner_user_id,start_at);
alter table public.talent_od_interviews enable row level security;
revoke all on public.talent_od_interviews from public,anon,authenticated;
grant select on public.talent_od_interviews to authenticated;
grant select,insert,update on public.talent_od_interviews to service_role;
create policy talent_od_interviews_owner_read on public.talent_od_interviews
 for select to authenticated using(owner_user_id=(select auth.uid()));
commit;