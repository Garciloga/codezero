-- Every vacancy has one shared rubric; candidate scores are computed from evidence.
begin;
alter table public.talent_od_requests add column scorecard jsonb not null default '[]'::jsonb
 check(jsonb_typeof(scorecard)='array');
commit;