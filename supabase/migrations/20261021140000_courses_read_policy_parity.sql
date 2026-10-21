-- Production already has this policy (created outside the migration history); environments
-- built from the repository did not, so learners could not read the published course
-- catalog there. Same name and predicate as production, so applying it is a no-op in prod.
drop policy if exists "Authenticated users can read courses" on public.courses;
create policy "Authenticated users can read courses" on public.courses
  as permissive for select to authenticated using (status = 'published');
