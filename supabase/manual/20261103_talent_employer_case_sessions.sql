-- Garciloga Talent: owner-led evaluation sessions operated directly inside each private employer case.
-- Apply after 20261103_talent_employer_evidence_bridge.sql and 20261103_talent_employer_operations_end_to_end.sql.
begin;
create table if not exists public.talent_employer_case_sessions (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 link_id uuid not null,
 kind text not null check(kind in ('interview','assessment','roleplay')),
 title text not null check(length(btrim(title)) between 3 and 180),
 instructions text not null check(length(btrim(instructions)) between 15 and 6000),
 criteria text not null check(length(btrim(criteria)) between 8 and 3000),
 scheduled_at timestamptz,
 duration_minutes integer not null default 45 check(duration_minutes between 10 and 240),
 status text not null default 'planned' check(status in ('planned','in_progress','completed','canceled')),
 score integer check(score between 0 and 100),
 result_summary text check(result_summary is null or length(btrim(result_summary)) between 12 and 2400),
 private_notes text check(private_notes is null or length(private_notes)<=6000),
 evidence_id uuid unique references public.talent_employer_case_evidence(id),
 started_at timestamptz,
 completed_at timestamptz,
 created_by uuid not null references auth.users(id),
 completed_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(link_id,request_id) references public.talent_employer_candidate_links(id,request_id),
 constraint talent_employer_session_completion check(
  (status='completed' and score is not null and result_summary is not null and evidence_id is not null and completed_at is not null and completed_by is not null)
  or (status<>'completed' and evidence_id is null and completed_at is null))
);
create index if not exists talent_employer_case_sessions_case
 on public.talent_employer_case_sessions(request_id,created_at desc);
alter table public.talent_employer_case_sessions enable row level security;
revoke all on public.talent_employer_case_sessions from public,anon,authenticated;
grant select,insert,update on public.talent_employer_case_sessions to service_role;

create or replace function public.talent_employer_finish_case_session(
 p_session uuid,p_actor uuid,p_score integer,p_summary text,p_notes text
) returns uuid language plpgsql security invoker set search_path=public as $$
declare row public.talent_employer_case_sessions%rowtype;
 case_row public.talent_employer_requests%rowtype;
 link_row public.talent_employer_candidate_links%rowtype;
 new_evidence uuid;
begin
 if p_actor is null or p_score is null or p_score<0 or p_score>100 or
    length(btrim(coalesce(p_summary,''))) not between 12 and 2400 or
    length(coalesce(p_notes,''))>6000 then raise exception 'TALENT_INVALID_RESULT'; end if;
 select * into row from public.talent_employer_case_sessions where id=p_session for update;
 if not found then raise exception 'TALENT_SESSION_NOT_FOUND'; end if;
 if row.status='completed' and row.evidence_id is not null then return row.evidence_id; end if;
 if row.status<>'in_progress' then raise exception 'TALENT_SESSION_NOT_IN_PROGRESS'; end if;
 select * into case_row from public.talent_employer_requests where id=row.request_id;
 if not found or case_row.status not in ('approved','in_progress','shortlist_ready')
 then raise exception 'TALENT_CASE_CLOSED'; end if;
 select * into link_row from public.talent_employer_candidate_links
 where id=row.link_id and request_id=row.request_id;
 if not found or link_row.consent_status<>'accepted' or link_row.revoked_at is not null
 then raise exception 'TALENT_CANDIDATE_CONSENT_REQUIRED'; end if;

 insert into public.talent_employer_case_evidence
 (request_id,link_id,kind,source,title,summary,human_reviewer,share_approved)
 values(row.request_id,row.link_id,row.kind,'manual',row.title,btrim(p_summary),p_actor,false)
 returning id into new_evidence;

 update public.talent_employer_case_sessions set
 status='completed',score=p_score,result_summary=btrim(p_summary),private_notes=nullif(btrim(p_notes),''),
 evidence_id=new_evidence,completed_at=now(),completed_by=p_actor,updated_at=now()
 where id=p_session;
 return new_evidence;
end; $$;

create or replace function public.talent_employer_case_session_audit()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if TG_OP='INSERT' or OLD.status is distinct from NEW.status then
  insert into public.talent_employer_case_history
  (request_id,actor_id,entity_kind,entity_id,action)
  values(NEW.request_id,coalesce(NEW.completed_by,NEW.created_by),
   'talent_employer_case_sessions',NEW.id,NEW.status);
 end if;
 return NEW;
end; $$;
drop trigger if exists talent_employer_case_session_audit on public.talent_employer_case_sessions;
create trigger talent_employer_case_session_audit
 after insert or update on public.talent_employer_case_sessions
 for each row execute function public.talent_employer_case_session_audit();

revoke all on function public.talent_employer_finish_case_session(uuid,uuid,integer,text,text) from public,anon,authenticated;
revoke all on function public.talent_employer_case_session_audit() from public,anon,authenticated;
grant execute on function public.talent_employer_finish_case_session(uuid,uuid,integer,text,text) to service_role;
grant execute on function public.talent_employer_case_session_audit() to service_role;
commit;
