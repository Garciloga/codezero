-- Owner internal reminders generated with interview scheduling, kept in existing case activity ledger.
-- Does not send email, WhatsApp, calendar invitations, or employer notifications.
begin;
alter table public.talent_employer_case_activities
 add column if not exists session_id uuid references public.talent_employer_case_sessions(id);
create unique index if not exists talent_employer_case_activities_session_reminder_unique
 on public.talent_employer_case_activities(session_id)
 where session_id is not null;

create or replace function public.talent_employer_plan_session_reminder()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare deadline timestamptz;
begin
 if new.scheduled_at is not null and new.status='planned' then
  deadline=greatest(now(),new.scheduled_at-interval '24 hours');
  insert into public.talent_employer_case_activities
   (request_id,link_id,session_id,kind,status,summary,next_step,due_at,created_by,updated_by)
  values(new.request_id,null,new.id,'followup','planned',
   left('Confirmar entrevista: '||new.title,2000),
   'Confirmar disponibilidad, instrucciones y hora con todas las personas autorizadas',
   deadline,new.created_by,new.created_by)
  on conflict(session_id) where session_id is not null
   do update set due_at=excluded.due_at,status='planned',
    completed_at=null,updated_at=now(),updated_by=excluded.updated_by;
 elsif new.status in ('in_progress','completed','canceled') then
  update public.talent_employer_case_activities
   set status='completed',completed_at=coalesce(completed_at,now()),updated_at=now(),updated_by=new.created_by
   where session_id=new.id and status in ('planned','in_progress');
 end if;
 return new;
end;
$$;
drop trigger if exists talent_employer_plan_session_reminder_trg on public.talent_employer_case_sessions;
create trigger talent_employer_plan_session_reminder_trg
 after insert or update of scheduled_at,status
 on public.talent_employer_case_sessions
 for each row execute function public.talent_employer_plan_session_reminder();
revoke all on function public.talent_employer_plan_session_reminder() from public,anon,authenticated;
grant execute on function public.talent_employer_plan_session_reminder() to service_role;
commit;