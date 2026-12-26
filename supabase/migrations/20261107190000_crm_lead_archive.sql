-- CRM lead inbox: reversible per-staff archive; keep intakes, accounts and contacts.
begin;
alter table public.crm_lead_intake_reads
 add column if not exists archived_at timestamptz;
create index if not exists crm_lead_intake_reads_archive_idx
 on public.crm_lead_intake_reads(user_id,archived_at)
 where archived_at is not null;
create or replace function public.crm_lead_set_archived(p_actor uuid,p_intake uuid,p_archived boolean)
returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_archived is null then raise exception 'INVALID_ARCHIVE_ACTION'; end if;
 if not exists(select 1 from public.crm_lead_intakes where id=p_intake) then return false; end if;
 if p_archived then
  -- Mark read in this user's inbox and the global notification center.
  perform public.crm_lead_mark_read(p_actor,p_intake);
  insert into public.crm_lead_intake_reads(intake_id,user_id,archived_at)
   values(p_intake,p_actor,now())
   on conflict(intake_id,user_id) do update set archived_at=excluded.archived_at;
 else
  update public.crm_lead_intake_reads set archived_at=null
   where intake_id=p_intake and user_id=p_actor;
 end if;
 return true;
end $$;
revoke all on function public.crm_lead_set_archived(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.crm_lead_set_archived(uuid,uuid,boolean) to service_role;
commit;
