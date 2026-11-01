-- Applied only to isolated QA project lfbviwinvgcydgcpfezp. Never a production rollout.
-- No authenticated/anonymous grants; existing service role may test only exact disposable identities.
create or replace function public.nara_qa_cleanup_attempt(p_actor uuid,p_run_id text,p_attempt_id text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if current_setting('role',true)<>'service_role' or p_run_id !~ '^\d{8}-[0-9a-f]{10}$'
 or p_attempt_id <> 'nara-'||p_run_id
 or not exists(select 1 from auth.users where id=p_actor and email='nara-qa-'||p_run_id||'-learner@example.invalid')
 then raise exception 'QA_FIXTURE_REQUIRED'; end if;
 delete from codezero_private.detroid_attempts where id=p_attempt_id and owner_id=p_actor;
 return not exists(select 1 from codezero_private.detroid_attempts where id=p_attempt_id and owner_id=p_actor);
end $$;
revoke all on function public.nara_qa_cleanup_attempt(uuid,text,text) from public,anon,authenticated;
grant execute on function public.nara_qa_cleanup_attempt(uuid,text,text) to service_role;

create or replace function public.nara_qa_finance_probe(p_actor uuid,p_learner uuid,p_run_id text) returns jsonb language plpgsql security definer set search_path='' as $$ declare request_id uuid:=gen_random_uuid(); entry_id uuid; replay_id uuid; payload jsonb; checked boolean:=false; begin if current_setting('role',true)<>'service_role' or p_run_id !~ '^\d{8}-[0-9a-f]{10}$' or not exists(select 1 from auth.users where id=p_actor and email='nara-qa-'||p_run_id||'-owner@example.invalid') or not exists(select 1 from auth.users where id=p_learner and email='nara-qa-'||p_run_id||'-learner@example.invalid') then raise exception 'QA_FIXTURE_REQUIRED'; end if; payload=jsonb_build_object('operation_date',current_date::text,'kind','income','description','Nara QA rollback '||p_run_id,'amount_net',100,'iva_rate',0,'iva_amount',0,'iva_creditable',false,'retention_code','none','withheld_isr',0,'withheld_iva',0); begin entry_id=public.finance_create_entry_v2(p_actor,request_id,payload); replay_id=public.finance_create_entry_v2(p_actor,request_id,payload); if entry_id is null or replay_id is distinct from entry_id or (select count(*) from public.finance_entries where id=entry_id)<>1 or not exists(select 1 from public.admin_audit_log where target_id=entry_id::text and action='finance_entry_created_v2') or public.finance_actor_allowed_v2(p_learner,'finance.write') then raise exception 'QA_FINANCE_PROBE_FAILED'; end if; raise exception using errcode='ZQ001',message='ROLLBACK_QA_FINANCE_PROBE'; exception when sqlstate 'ZQ001' then checked=true; end; return jsonb_build_object('passed',checked and not exists(select 1 from public.finance_mutations_v2 where request_key=request_id) and not exists(select 1 from public.finance_entries where request_key=request_id),'transaction','rolled_back','idempotency',checked,'audit',checked,'learnerDenied',checked); end $$; revoke all on function public.nara_qa_finance_probe(uuid,uuid,text) from public,anon,authenticated; grant execute on function public.nara_qa_finance_probe(uuid,uuid,text) to service_role;
