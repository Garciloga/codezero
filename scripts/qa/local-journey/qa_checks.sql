-- garciloga-qa · synthetic accounts and checks. Everything runs inside one DO block that
-- always ends with RAISE EXCEPTION, so PostgreSQL rolls back every write it made.
do $qa$
declare
 r jsonb := '[]'::jsonb;
 a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm_a uuid := gen_random_uuid(); adm_b uuid := gen_random_uuid();
 mem_a uuid := gen_random_uuid(); mem_b uuid := gen_random_uuid(); owner_id uuid;
 org_a uuid := gen_random_uuid(); org_b uuid := gen_random_uuid();
 n int; x uuid; y uuid; t bigint; s text; ok boolean; k uuid := gen_random_uuid();
begin
 select id into owner_id from public.profiles where role='owner' limit 1;

 -- ACC-01 accounts created the way GoTrue does: auth.users row fires on_auth_user_created.
 begin
  insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,raw_user_meta_data,created_at,updated_at)
  select id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',e,now(),jsonb_build_object('full_name','QA '||e),now(),now()
  from (values (a,'qa-a@garciloga-qa.test'),(b,'qa-b@garciloga-qa.test'),(adm_a,'qa-admin-a@garciloga-qa.test'),(adm_b,'qa-admin-b@garciloga-qa.test'),
               (mem_a,'qa-member-a@garciloga-qa.test'),(mem_b,'qa-member-b@garciloga-qa.test')) v(id,e);
  select count(*) into n from public.profiles where id in (a,b,adm_a,adm_b,mem_a,mem_b) and status='active' and role::text not in ('owner','admin');
  r := r || jsonb_build_object('id','ACC-01','ok',n=6,'note',n||'/6 perfiles activos sin rol privilegiado');
 exception when others then r := r || jsonb_build_object('id','ACC-01','ok',false,'note',sqlerrm); end;

 -- SEC-01 profile isolation and no self-escalation.
 begin
  execute 'set local role authenticated'; perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  select count(*) into n from public.profiles;
  begin update public.profiles set role='owner', plan_name='pro' where id=a; ok:=false; exception when others then ok:=true; end;
  if not ok then select (role::text<>'owner' and plan_name<>'pro') into ok from public.profiles where id=a; end if;
  execute 'set local role postgres';
  r := r || jsonb_build_object('id','SEC-01','ok',n=1 and ok,'note','ve '||n||' perfil(es); escalada rechazada='||ok);
 exception when others then execute 'set local role postgres'; r := r || jsonb_build_object('id','SEC-01','ok',false,'note',sqlerrm); end;

 -- ENT-01 two companies with contract and owner membership.
 begin
  insert into public.organizations(id,name,active) values (org_a,'QA Empresa A',true),(org_b,'QA Empresa B',true);
  insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by)
  values (org_a,'QA-A',3,'enterprise',now()+interval '30 days',owner_id),(org_b,'QA-B',3,'enterprise',now()+interval '30 days',owner_id);
  insert into public.organization_memberships(organization_id,user_id,display_name,role,active) values (org_a,adm_a,'Admin A','owner',true),(org_b,adm_b,'Admin B','owner',true);
  insert into codezero_private.qa_organization_seat_limits(organization_id,max_seats) values (org_a,3),(org_b,3);
  perform public.rebuild_organization_access(org_a); perform public.rebuild_organization_access(org_b);
  r := r || jsonb_build_object('id','ENT-01','ok',true,'note','cupos A='||public.company_seat_usage(org_a)||'/3');
 exception when others then r := r || jsonb_build_object('id','ENT-01','ok',false,'note',sqlerrm); end;

 -- ENT-02 invitation flow and cross-company denial.
 begin
  execute 'set local role service_role';
  x := public.create_company_invitation(org_a,adm_a,'qa-member-a@garciloga-qa.test','learner',null,null);
  begin perform public.accept_company_invitation(x,mem_b,'qa-member-b@garciloga-qa.test','Intruso'); ok:=false; exception when others then ok:=true; end;
  y := public.accept_company_invitation(x,mem_a,'qa-member-a@garciloga-qa.test','Miembro A');
  begin perform public.create_company_invitation(org_b,adm_a,'qa-x@garciloga-qa.test','learner',null,null); s:='permitido'; exception when others then s:=sqlerrm; end;
  x := public.create_company_invitation(org_b,adm_b,'qa-member-b@garciloga-qa.test','learner',null,null);
  perform public.accept_company_invitation(x,mem_b,'qa-member-b@garciloga-qa.test','Miembro B');
  execute 'set local role postgres';
  r := r || jsonb_build_object('id','ENT-02','ok',ok and y=org_a and s<>'permitido','note','correo ajeno rechazado='||ok||'; admin A invitando en B → '||s);
 exception when others then execute 'set local role postgres'; r := r || jsonb_build_object('id','ENT-02','ok',false,'note',sqlerrm); end;

 -- ENT-03 tenant isolation through RLS.
 begin
  execute 'set local role authenticated'; perform set_config('request.jwt.claims',jsonb_build_object('sub',adm_a,'role','authenticated')::text,true);
  select count(*) into n from public.organizations where id=org_b;
  select count(*) + n into n from public.organization_memberships where organization_id=org_b;
  select count(*) into t from public.organization_memberships where organization_id=org_a;
  execute 'set local role postgres';
  r := r || jsonb_build_object('id','ENT-03','ok',n=0 and t=2,'note','admin A: filas de B='||n||', miembros propios='||t);
 exception when others then execute 'set local role postgres'; r := r || jsonb_build_object('id','ENT-03','ok',false,'note',sqlerrm); end;

 -- ENT-04 seat limit.
 begin
  execute 'set local role service_role';
  perform public.create_company_invitation(org_a,adm_a,'qa-extra-1@garciloga-qa.test','learner',null,null);
  begin perform public.create_company_invitation(org_a,adm_a,'qa-extra-2@garciloga-qa.test','learner',null,null); s:='permitido'; exception when others then s:=sqlerrm; end;
  execute 'set local role postgres';
  r := r || jsonb_build_object('id','ENT-04','ok',s<>'permitido','note','cuarta plaza → '||s);
 exception when others then execute 'set local role postgres'; r := r || jsonb_build_object('id','ENT-04','ok',false,'note',sqlerrm); end;

 -- SUP-01 support ticket privacy.
 begin
  execute 'set local role service_role';
  t := public.mutate_support_ticket(a,'create',null,jsonb_build_object('subject','QA no carga examen','description','Prueba sintética de aislamiento de tickets.','category','tecnico'));
  begin perform public.mutate_support_ticket(b,'reply',t,'{"body":"hola"}'); ok:=false; exception when others then ok:=true; end;
  execute 'set local role authenticated'; perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
  select count(*) into n from public.support_tickets where id=t;
  execute 'set local role postgres';
  r := r || jsonb_build_object('id','SUP-01','ok',n=0 and ok,'note','B ve '||n||' tickets de A; respuesta ajena rechazada='||ok);
 exception when others then execute 'set local role postgres'; r := r || jsonb_build_object('id','SUP-01','ok',false,'note',sqlerrm); end;

 -- FIN-01 manual entry idempotency (#134 contract).
 begin
  execute 'set local role service_role';
  x := public.finance_create_manual_entry(current_date,'income','QA venta sintética',1000,0.16,160,false,'none',0,0,owner_id,k);
  y := public.finance_create_manual_entry(current_date,'income','QA venta sintética',1000,0.16,160,false,'none',0,0,owner_id,k);
  begin perform public.finance_create_manual_entry(current_date,'income','QA venta sintética',2000,0.16,320,false,'none',0,0,owner_id,k); s:='permitido'; exception when others then s:=sqlerrm; end;
  execute 'set local role postgres';
  r := r || jsonb_build_object('id','FIN-01','ok',x=y and s='IDEMPOTENCY_CONFLICT','note','reenvío mismo id='||(x=y)||'; payload distinto → '||s);
 exception when others then execute 'set local role postgres'; r := r || jsonb_build_object('id','FIN-01','ok',false,'note',sqlerrm); end;

 -- WH-01 Stripe webhook claim (#137 contract).
 begin
  execute 'set local role service_role';
  x := gen_random_uuid();
  s := public.stripe_claim_webhook_event('evt_qa_claude_0001','invoice.paid',x);
  s := s||','||public.stripe_claim_webhook_event('evt_qa_claude_0001','invoice.paid',gen_random_uuid());
  ok := public.stripe_finish_webhook_event('evt_qa_claude_0001',gen_random_uuid(),true,null);
  s := s||',ajeno='||ok||',propio='||public.stripe_finish_webhook_event('evt_qa_claude_0001',x,true,null);
  s := s||','||public.stripe_claim_webhook_event('evt_qa_claude_0001','invoice.paid',gen_random_uuid());
  execute 'set local role postgres';
  r := r || jsonb_build_object('id','WH-01','ok',s='claimed,busy,ajeno=false,propio=true,processed','note',s);
 exception when others then execute 'set local role postgres'; r := r || jsonb_build_object('id','WH-01','ok',false,'note',sqlerrm); end;

 -- LRN-QA: the learner journey needs these server RPCs; record whether QA has them.
 select string_agg(f, ',') into s from unnest(array['complete_verified_lesson','submit_graded_lesson_attempt','finish_exam_sitting']) f
 where not exists(select 1 from pg_proc where proname=f and pronamespace='public'::regnamespace);
 select count(*) into n from public.levels;
 r := r || jsonb_build_object('id','LRN-QA','ok',s is null and n>0,'note','faltan RPC: '||coalesce(s,'ninguna')||'; niveles en catálogo: '||n);

 raise exception 'QA_RESULTS %', r;
end $qa$;
