-- Restore owner notices for first-time Suite leads (additive, idempotent).
-- capture_suite_lead only notified owners when the prospect already existed; the
-- trigger that covered new prospects was removed. Same signature, grants unchanged.
begin;
create or replace function public.capture_suite_lead(p_actor uuid,p_request_key text,p_company text,p_name text,p_email text,p_solution text,p_origin text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare account uuid;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active') then raise exception 'FORBIDDEN';end if;
 if length(trim(p_company)) not between 2 and 160 or length(trim(p_name)) not between 2 and 120
 or length(p_email)>200 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 or p_solution not in ('development','decisions','teams','intelligence','career','talent','suite')
 or p_origin not in ('contact','demo','quote') or p_request_key !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_LEAD';end if;
 -- Serialize both exact retries and separate requests for the same normalized contact/company.
 perform pg_advisory_xact_lock(hashtextextended(lower(trim(p_email))||':'||lower(trim(p_company)),0));
 select account_id into account from public.suite_lead_receipts where request_key=p_request_key;
 if account is not null then return account;end if;
 select a.id into account from public.crm_accounts a join public.crm_contacts c on c.account_id=a.id
 where c.email=lower(trim(p_email)) and lower(a.name)=lower(trim(p_company)) order by a.created_at desc limit 1;
 if account is null then
  account:=public.crm_create_account(p_actor,trim(p_company),'web',trim(p_name),lower(trim(p_email)),null,null,null,
   'Solicitud '||p_origin||' · '||p_solution,null);
 end if;
 -- Notify owners for new AND existing prospects. New prospects used to rely on the
 -- notify_new_prospect trigger, which was removed from 20261103125656; without this,
 -- a first-time request produced no owner notice. Payload carries no PII beyond the company name.
 insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href)
 select id,'crm-request:'||p_request_key,'operations','Nueva solicitud: '||left(trim(p_company),160),'/admin/direccion/clientes/'||account
 from public.profiles where role='owner' and status='active' on conflict(user_id,dedupe_key) do nothing;
 insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
 values(account,p_actor,'note','Solicitud recibida desde Garciloga Suite',jsonb_build_object('solution',p_solution,'origin',p_origin,'consent','suite-contact-v1'));
 insert into public.suite_lead_receipts(request_key,account_id) values(p_request_key,account);
 return account;
end $$;
revoke all on function public.capture_suite_lead(uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.capture_suite_lead(uuid,text,text,text,text,text,text) to service_role;
commit;
