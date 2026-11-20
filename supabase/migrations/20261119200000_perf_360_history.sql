-- Historical comparison across CLOSED 360 group cycles for one person.
-- Reuses perf_skills_gap per cycle, so access (self or leader, seat-checked) and the
-- re-identification rules (>=3 raters, closed cycles only) are identical. Open cycles never appear.
begin;

create or replace function public.perf_360_history(p_org uuid, p_subject uuid)
returns table(cycle_id uuid, cycle_name text, ends_on date, competency_key text,
              current_level numeric, required_level numeric, gap numeric, rater_count int)
language plpgsql stable security definer set search_path='' as $$
declare c record;
begin
 if not codezero_private.perf_active_member(p_org)
    or not codezero_private.org_module_access(p_org,p_subject,'performance_reviews')
    or not (p_subject = auth.uid() or codezero_private.perf_is_leader(p_org,p_subject)) then
   raise exception 'perf: sin acceso' using errcode='42501'; end if;
 for c in
   select pc.id, pc.name, pc.ends_on from public.perf_review_cycles pc
   join public.perf_360_cycle_roster r on r.cycle_id = pc.id and r.subject_id = p_subject
   where pc.organization_id = p_org and pc.review_mode = '360' and pc.state = 'closed'
   order by pc.ends_on desc limit 10
 loop
   return query select c.id, c.name, c.ends_on, g.competency_key, g.current_level, g.required_level, g.gap, g.peer_count
     from public.perf_skills_gap(c.id, p_subject) g;
 end loop;
end $$;
revoke all on function public.perf_360_history(uuid,uuid) from public,anon,authenticated;
grant execute on function public.perf_360_history(uuid,uuid) to authenticated;
commit;
