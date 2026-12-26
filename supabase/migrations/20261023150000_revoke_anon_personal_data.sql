-- Cierre C.5 · DAT-01: anon kept table privileges on nine personal-data tables. RLS already returned 0 rows
-- (measured 22 oct), but it was the only barrier. No page reads them without a session: public readers use
-- service_role and signed-in pages use authenticated. QA already runs without these grants.
revoke all on public.support_tickets from anon;
revoke all on public.support_ticket_messages from anon;
revoke all on public.lesson_progress from anon;
revoke all on public.exam_attempts from anon;
revoke all on public.exercise_attempts from anon;
revoke all on public.project_submissions from anon;
revoke all on public.certificates from anon;
revoke all on public.support_suggestions from anon;
do $$ begin
 if to_regclass('public.account_addons') is not null then execute 'revoke all on public.account_addons from anon'; end if;
end $$;
