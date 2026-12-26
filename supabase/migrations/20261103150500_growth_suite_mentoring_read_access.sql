-- Existing mentoring_pairs table had RLS enabled without a participant SELECT policy.
-- This affects only a participant's own mentorships and is required to verify session RLS.
grant select on public.mentoring_pairs to authenticated;
create policy "Mentoring agreement readable only by active participants"
 on public.mentoring_pairs for select to authenticated using (
  (mentor_id=(select auth.uid()) or mentee_id=(select auth.uid()))
  and exists(select 1 from public.organization_memberships mine
   where mine.organization_id=mentoring_pairs.organization_id
   and mine.user_id=(select auth.uid()) and mine.active)
);
drop policy if exists "Mentoring session participants, both active in same organization"
 on public.suite_mentoring_sessions;
create policy "Mentoring sessions readable only by consenting participants"
 on public.suite_mentoring_sessions for select to authenticated using (
 exists (
  select 1 from public.mentoring_pairs p
  where p.id=suite_mentoring_sessions.pair_id
    and p.organization_id=suite_mentoring_sessions.organization_id
    and (p.mentor_id=(select auth.uid()) or p.mentee_id=(select auth.uid()))
    and p.mentor_accepted_at is not null
    and p.mentee_accepted_at is not null
    and p.ended_at is null
 )
);
