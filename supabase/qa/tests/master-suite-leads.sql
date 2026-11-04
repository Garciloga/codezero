begin;
create temp table suite_lead_qa as select
 (select id from public.profiles where role='owner' and status='active' limit 1) actor,
 encode(gen_random_bytes(32),'hex') request_key,
 'Suite QA transaction '||gen_random_uuid()::text company;
do $$declare a uuid;b uuid;c uuid;ctx record;n integer;begin
 select * into ctx from suite_lead_qa;
 if ctx.actor is null then raise exception 'BLOCKED: no owner';end if;
 a:=public.capture_suite_lead(ctx.actor,ctx.request_key,ctx.company,'Synthetic contact','master-suite-qa@example.test','suite','demo');
 b:=public.capture_suite_lead(ctx.actor,ctx.request_key,ctx.company,'Synthetic contact','master-suite-qa@example.test','suite','demo');
 c:=public.capture_suite_lead(ctx.actor,encode(gen_random_bytes(32),'hex'),ctx.company,'Synthetic contact','master-suite-qa@example.test','talent','quote');
 if a<>b or b<>c then raise exception 'FAIL: duplicate prospect';end if;
 select count(*) into n from public.suite_lead_receipts where account_id=a;
 if n<>2 then raise exception 'FAIL: retry receipt';end if;
 select count(*) into n from public.user_inbox_notifications where href='/admin/direccion/clientes/'||a;
 if n<2 then raise exception 'FAIL: owner notifications';end if;
end$$;
rollback;
select 'PASS: QA prospect capture, retry idempotency, repeated-contact reuse, receipts and owner notifications; all fixture data rolled back' result;
