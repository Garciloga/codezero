-- Evaluator kinds allowed per review mode. Closes the de-facto 360° path where a legacy
-- 'custom' cycle with includes_peers collected peer AND direct-report reviews without
-- consuming a whole-team 360 group-cycle credit.
--   90  : manager
--   180 : self + manager
--   270 / custom / adhoc : self + manager + ONE of (peer | direct_report) per cycle
--   360 : all kinds, only for rostered subjects (see 20261119120000)
begin;

create or replace function codezero_private.perf_review_kind_by_mode_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_mode text; v_other text;
begin
 select review_mode into v_mode from public.perf_review_cycles where id = new.cycle_id;
 if v_mode = '360' then return new; end if;
 if v_mode = '90' and new.kind <> 'manager'
    or v_mode = '180' and new.kind not in ('self','manager') then
   raise exception 'PERF_KIND_NOT_ALLOWED_FOR_MODE' using errcode='22023'; end if;
 if new.kind in ('peer','direct_report') then
   v_other := case new.kind when 'peer' then 'direct_report' else 'peer' end;
   -- serialize per cycle so two concurrent inserts cannot combine both kinds
   perform pg_advisory_xact_lock(hashtextextended(new.cycle_id::text, 360));
   if exists(select 1 from public.perf_reviews r where r.cycle_id = new.cycle_id and r.kind = v_other) then
     raise exception 'PERF360_REQUIRES_GROUP_CYCLE_CREDIT' using errcode='42501'; end if;
 end if;
 return new;
end $$;
revoke all on function codezero_private.perf_review_kind_by_mode_guard() from public,anon,authenticated;
drop trigger if exists perf_review_kind_by_mode_guard on public.perf_reviews;
create trigger perf_review_kind_by_mode_guard before insert or update of kind, cycle_id on public.perf_reviews
 for each row execute function codezero_private.perf_review_kind_by_mode_guard();
commit;
