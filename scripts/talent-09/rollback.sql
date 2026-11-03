-- Disposable QA only. Deletes all intelligence history; leaves foundation untouched.
begin;
drop table public.talent_intelligence_exports;
drop table public.talent_intelligence_scenarios;
commit;
