-- Defense-in-depth: a direct PostgREST INSERT must not mark a hidden role/audience item.
-- Replaces only the academy progress INSERT policy; API authorization remains in place.
drop policy if exists "Academy personal progress create" on public.suite_academy_read_progress;
create policy "Academy personal progress create" on public.suite_academy_read_progress for insert to authenticated
with check (
 user_id=(select auth.uid()) and
 exists(
  select 1 from public.organization_memberships m
  join public.organizations o on o.id=m.organization_id and o.active
  join public.organization_academies a on a.organization_id=m.organization_id and a.published
  join public.organization_academy_items i on i.organization_id=m.organization_id
   and i.id=suite_academy_read_progress.item_id
  where m.organization_id=suite_academy_read_progress.organization_id
    and m.user_id=(select auth.uid()) and m.active
    and (
      i.audience='all'
      or (i.audience='employees' and m.member_kind is distinct from 'partner')
      or (i.audience='partners' and m.member_kind='partner')
    )
    and (cardinality(i.positions)=0
      or (m.learning_position_key is not null and m.learning_position_key=any(i.positions)))
 )
);
