-- RPCs for the 360° group-cycle admin screen (/desempeno/360).
-- Creating a draft never consumes a credit; opening still goes through perf_360_open_cycle.
begin;

create or replace function public.perf_360_create_draft_cycle(p_org uuid, p_name text, p_starts date, p_ends date)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_name text := btrim(coalesce(p_name,''));
begin
 if not codezero_private.perf_is_org_admin(p_org) or not codezero_private.perf_active_member(p_org)
    or not codezero_private.org_module_access(p_org, auth.uid(), 'performance_reviews') then
   raise exception 'PERF360_FORBIDDEN' using errcode='42501'; end if;
 if char_length(v_name) not between 2 and 120 or p_starts is null or p_ends is null or p_ends < p_starts then
   raise exception 'PERF360_BAD_INPUT' using errcode='22023'; end if;
 insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,includes_peers,review_mode,created_by)
 values (p_org, v_name, p_starts, p_ends, 'draft', true, '360', auth.uid()) returning id into v_id;
 return v_id;
end $$;

-- Admin-only list of people who can be evaluated (active + performance seat). No private fields.
create or replace function public.perf_360_roster_candidates(p_org uuid)
returns table(user_id uuid, display_name text) language plpgsql stable security definer set search_path='' as $$
begin
 if not codezero_private.perf_is_org_admin(p_org) or not codezero_private.perf_active_member(p_org) then
   raise exception 'PERF360_FORBIDDEN' using errcode='42501'; end if;
 return query select m.user_id, coalesce(nullif(btrim(m.display_name),''),'Persona del equipo')
  from public.organization_memberships m
  where m.organization_id = p_org and m.active
    and codezero_private.org_module_access(p_org, m.user_id, 'performance_reviews')
  order by 2 limit 500;
end $$;

revoke all on function public.perf_360_create_draft_cycle(uuid,text,date,date) from public,anon,authenticated;
revoke all on function public.perf_360_roster_candidates(uuid) from public,anon,authenticated;
grant execute on function public.perf_360_create_draft_cycle(uuid,text,date,date) to authenticated;
grant execute on function public.perf_360_roster_candidates(uuid) to authenticated;
commit;
