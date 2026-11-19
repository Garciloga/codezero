-- Anti re-identification for multi-rater results.
-- 1) Peer/direct-report aggregate needs >= 3 responses (was 2: a rater could subtract own score).
-- 2) In 360 cycles the rater aggregate and its count stay hidden until the cycle is CLOSED, so
--    comparing results before/after one more submission cannot reveal that rater's scores.
-- 3) Group report: admin only, closed 360 cycle, competencies with >= 5 evaluated people only.
begin;

create or replace function public.perf_skills_gap(p_cycle uuid, p_subject uuid)
returns table(
  competency_key text, weight text, required_level numeric,
  self_score numeric, manager_score numeric, peer_score numeric, peer_count int,
  current_level numeric, gap numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid; v_mode text; v_state text; v_raters_visible boolean;
begin
  select organization_id, review_mode, state into v_org, v_mode, v_state
    from public.perf_review_cycles where id=p_cycle;
  if v_org is null or not codezero_private.perf_active_member(v_org)
    or not codezero_private.org_module_access(v_org,p_subject,'performance_reviews') or not (p_subject = auth.uid() or codezero_private.perf_is_leader(v_org, p_subject)) then
    raise exception 'perf: sin acceso' using errcode='42501';
  end if;
  v_raters_visible := v_mode is distinct from '360' or v_state = 'closed';

  return query
  with s as (
    select sc.competency_key k, sc.weight w, sc.required_level req, r.kind, sc.score
    from public.perf_reviews r join public.perf_review_scores sc on sc.review_id=r.id
    where r.cycle_id=p_cycle and r.subject_id=p_subject and r.state='submitted'),
  agg as (
    select k, max(w) w, max(req) req,
      avg(score) filter (where kind='self')::numeric selfv,
      avg(score) filter (where kind='manager')::numeric mgr,
      avg(score) filter (where kind in ('peer','direct_report'))::numeric peer,
      count(*) filter (where kind in ('peer','direct_report'))::int pc
    from s group by k),
  fin as (
    select a.*, (v_raters_visible and a.pc >= 3) ok,
      case when v_raters_visible and a.pc >= 3 then a.peer end peer_ok
    from agg a),
  cur as (
    select f.*, (coalesce(f.mgr*0.5,0)+coalesce(f.selfv*0.2,0)+coalesce(f.peer_ok*0.3,0))
      / nullif((case when f.mgr is not null then 0.5 else 0 end)
              +(case when f.selfv is not null then 0.2 else 0 end)
              +(case when f.ok then 0.3 else 0 end),0) c
    from fin f)
  select x.k, x.w, x.req, round(x.selfv,2), round(x.mgr,2), round(x.peer_ok,2),
         case when x.ok then x.pc else 0 end,
         round(x.c,2), round(x.req - x.c,2)
  from cur x
  order by round(x.req - x.c,2) desc nulls last, x.k;
end $$;

create or replace function public.perf_360_group_report(p_cycle uuid)
returns table(competency_key text, evaluated int, avg_current numeric, avg_required numeric, avg_gap numeric)
language plpgsql stable security definer set search_path='' as $$
declare c public.perf_review_cycles;
begin
 select * into c from public.perf_review_cycles where id = p_cycle;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id)
    or not codezero_private.perf_active_member(c.organization_id) then
   raise exception 'PERF360_FORBIDDEN' using errcode='42501'; end if;
 if c.review_mode <> '360' or c.state <> 'closed' then
   raise exception 'PERF360_REPORT_AFTER_CLOSE' using errcode='22023'; end if;
 return query
 with per_subject as (
   select r.subject_id, sc.competency_key k, max(sc.required_level) req,
     (coalesce(avg(sc.score) filter (where r.kind='manager')*0.5,0)
      + coalesce(avg(sc.score) filter (where r.kind='self')*0.2,0)
      + case when count(*) filter (where r.kind in ('peer','direct_report')) >= 3
             then avg(sc.score) filter (where r.kind in ('peer','direct_report'))*0.3 else 0 end)
     / nullif((case when count(*) filter (where r.kind='manager')>0 then 0.5 else 0 end)
             +(case when count(*) filter (where r.kind='self')>0 then 0.2 else 0 end)
             +(case when count(*) filter (where r.kind in ('peer','direct_report')) >= 3 then 0.3 else 0 end),0) cur
   from public.perf_reviews r
   join public.perf_review_scores sc on sc.review_id = r.id
   join public.perf_360_cycle_roster ro on ro.cycle_id = r.cycle_id and ro.subject_id = r.subject_id
   where r.cycle_id = p_cycle and r.state = 'submitted'
   group by r.subject_id, sc.competency_key)
 select k, count(*)::int, round(avg(cur),2), round(avg(req),2), round(avg(req - cur),2)
 from per_subject where cur is not null
 group by k having count(*) >= 5
 order by avg(req - cur) desc nulls last, k;
end $$;

revoke all on function public.perf_360_group_report(uuid) from public,anon,authenticated;
grant execute on function public.perf_360_group_report(uuid) to authenticated;
commit;
