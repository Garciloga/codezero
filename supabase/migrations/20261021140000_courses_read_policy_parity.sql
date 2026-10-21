-- Production already has this policy (created outside the migration history); environments
-- built from the repository did not, so learners could not read the published course
-- catalog there. Created only when missing: in production it is a no-op and takes no
-- exclusive lock on the busy courses table.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='courses'
                 and policyname='Authenticated users can read courses') then
    create policy "Authenticated users can read courses" on public.courses
      as permissive for select to authenticated using (status = 'published');
  end if;
end $$;
