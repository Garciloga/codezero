-- PASO 1 · parte 3 de 7 · Pegar COMPLETO en el SQL Editor de garciloga-qa (NO codezero) y ejecutar.
-- Debe terminar sin error. Luego la parte 4.

-- Screening Background · private evidence files and personal-data redaction (D8 mechanism).
-- Bucket follows the business-ops pattern: NO storage policies for anon/authenticated. The server
-- first authorizes through these SECURITY DEFINER RPCs with the user's session, then uses the
-- service client to upload / sign a 60 s URL / delete. When redaction must run is a legal policy
-- decision; this migration only provides the controlled, audited mechanism.
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('screening-evidence','screening-evidence',false,10485760,array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=false,file_size_limit=10485760,
 allowed_mime_types=array['application/pdf','image/png','image/jpeg','image/webp'];

alter table public.screening_cases add column if not exists redacted_at timestamptz;

alter table public.screening_audit_events drop constraint if exists screening_audit_events_event_kind_check;
alter table public.screening_audit_events add constraint screening_audit_events_event_kind_check check (event_kind in
 ('case_created','consent_granted','consent_declined','consent_withdrawn','check_updated','review_finalized',
  'evidence_added','evidence_downloaded','evidence_redacted'));

create table if not exists public.screening_evidence_files (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 check_type text not null,
 object_path text not null unique,
 file_name text not null check (char_length(file_name) between 1 and 160),
 mime_type text not null check (mime_type in ('application/pdf','image/png','image/jpeg','image/webp')),
 size_bytes integer not null check (size_bytes between 1 and 10485760),
 stored boolean not null default false,
 uploaded_by uuid not null,
 created_at timestamptz not null default now(),
 redacted_at timestamptz,
 unique (organization_id,id),
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade,
 foreign key (case_id,check_type) references public.screening_checks(case_id,check_type) on delete cascade,
 foreign key (organization_id,uploaded_by) references public.organization_memberships(organization_id,user_id),
 check (object_path = organization_id::text || '/' || case_id::text || '/' || id::text)
);
create index if not exists screening_evidence_case_idx on public.screening_evidence_files(case_id,check_type);
alter table public.screening_evidence_files enable row level security;
revoke all on public.screening_evidence_files from public,anon,authenticated;
grant select on public.screening_evidence_files to authenticated;
drop policy if exists screening_evidence_admin_read on public.screening_evidence_files;
create policy screening_evidence_admin_read on public.screening_evidence_files
for select to authenticated using (codezero_private.screening_is_admin(organization_id));

-- Step 1 of an upload: authorize and reserve the object path. The file is invisible (stored=false)
-- until the server confirms the upload succeeded.
create or replace function public.screening_evidence_register(
 p_case uuid,p_check text,p_file_name text,p_mime text,p_size integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_id uuid := gen_random_uuid(); v_path text;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_is_admin(c.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state<>'granted' or c.status not in ('in_review','needs_clarification')
 then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501'; end if;
 if not exists(select 1 from public.screening_checks k where k.case_id=p_case and k.check_type=p_check)
  or p_file_name is null or char_length(btrim(p_file_name)) not between 1 and 160
  or p_mime not in ('application/pdf','image/png','image/jpeg','image/webp')
  or p_size is null or p_size not between 1 and 10485760
 then raise exception 'SCREENING_INVALID_EVIDENCE' using errcode='22023'; end if;
 if (select count(*) from public.screening_evidence_files f where f.case_id=p_case and f.redacted_at is null)>=60
 then raise exception 'SCREENING_EVIDENCE_LIMIT' using errcode='22023'; end if;
 v_path := c.organization_id::text||'/'||c.id::text||'/'||v_id::text;
 insert into public.screening_evidence_files(id,organization_id,case_id,check_type,object_path,file_name,mime_type,size_bytes,uploaded_by)
 values(v_id,c.organization_id,c.id,p_check,v_path,btrim(p_file_name),p_mime,p_size,auth.uid());
 return jsonb_build_object('fileId',v_id,'objectPath',v_path);
end $$;

-- Step 2: the server reports the outcome. Success makes it visible and audits it; failure removes the row.
create or replace function public.screening_evidence_confirm(p_file uuid,p_stored boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare f public.screening_evidence_files;
begin
 select * into f from public.screening_evidence_files where id=p_file for update;
 if not found or f.stored or f.uploaded_by<>auth.uid() or not codezero_private.screening_is_admin(f.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if not p_stored then delete from public.screening_evidence_files where id=p_file; return false; end if;
 update public.screening_evidence_files set stored=true where id=p_file;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,check_type,summary)
 values(f.organization_id,f.case_id,'evidence_added',auth.uid(),'reviewer',f.check_type,left(f.file_name,400));
 return true;
end $$;

-- Every download is authorized and audited; the server then signs a 60 s URL.
create or replace function public.screening_evidence_download(p_file uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.screening_evidence_files;
begin
 select * into f from public.screening_evidence_files where id=p_file;
 if not found or not codezero_private.screening_is_admin(f.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if not f.stored or f.redacted_at is not null then raise exception 'SCREENING_EVIDENCE_UNAVAILABLE' using errcode='22023'; end if;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,check_type,summary)
 values(f.organization_id,f.case_id,'evidence_downloaded',auth.uid(),'reviewer',f.check_type,left(f.file_name,400));
 return jsonb_build_object('objectPath',f.object_path,'fileName',f.file_name);
end $$;

-- D8 mechanism: only after the candidate declined/withdrew consent (case cancelled). Removes
-- candidate identity and evidence content, keeps the audit trail (what happened, not the data).
-- Returns the object paths the server must delete from the private bucket.
create or replace function public.screening_case_redact(p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_paths jsonb;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_is_admin(c.organization_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state not in ('declined','withdrawn') or c.status<>'cancelled'
 then raise exception 'SCREENING_REDACTION_NOT_ALLOWED' using errcode='22023'; end if;
 -- Always return every object path of the case so a retry can finish deleting files
 -- if a previous storage removal failed (removing a missing object is harmless).
 select coalesce(jsonb_agg(f.object_path),'[]'::jsonb) into v_paths
  from public.screening_evidence_files f where f.case_id=p_case;
 if c.redacted_at is not null then return jsonb_build_object('alreadyRedacted',true,'objectPaths',v_paths); end if;
 update public.screening_evidence_files set redacted_at=now(),file_name='archivo-retirado' where case_id=p_case and redacted_at is null;
 update public.screening_checks set evidence_summary=null,evidence_source=null where case_id=p_case;
 update public.screening_audit_events set summary=null
  where case_id=p_case and event_kind in ('evidence_added','evidence_downloaded');
 update public.screening_cases set candidate_name='Datos retirados',candidate_email='retirado@redacted.invalid',
  redacted_at=now(),updated_at=now() where id=p_case;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind)
 values(c.organization_id,c.id,'evidence_redacted',auth.uid(),'reviewer');
 return jsonb_build_object('alreadyRedacted',false,'objectPaths',v_paths);
end $$;

revoke all on function public.screening_evidence_register(uuid,text,text,text,integer) from public,anon,authenticated;
revoke all on function public.screening_evidence_confirm(uuid,boolean) from public,anon,authenticated;
revoke all on function public.screening_evidence_download(uuid) from public,anon,authenticated;
revoke all on function public.screening_case_redact(uuid) from public,anon,authenticated;
grant execute on function public.screening_evidence_register(uuid,text,text,text,integer) to authenticated;
grant execute on function public.screening_evidence_confirm(uuid,boolean) to authenticated;
grant execute on function public.screening_evidence_download(uuid) to authenticated;
grant execute on function public.screening_case_redact(uuid) to authenticated;
commit;
