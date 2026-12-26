-- Cierre C.1–C.3 · prueba integral por rol. Ejecutar SOLO en QA (proyecto lfbviwinvgcydgcpfezp).
-- Crea cuentas, compañías e intentos de prueba dentro de un bloque que termina con RAISE EXCEPTION:
-- Postgres revierte todo y el mensaje E2E_RESULT trae el resultado de cada comprobación ([{check, ok, detail}]).
-- Resultado del 23 oct 2026: 36/36 ok (tras 20261023160000_onboarding_managers_confirm.sql).
do $e2e$
declare
 owner uuid:=gen_random_uuid(); fin uuid:=gen_random_uuid(); mgr uuid:=gen_random_uuid(); ana uuid:=gen_random_uuid(); peer uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
 orga uuid:=gen_random_uuid(); orgb uuid:=gen_random_uuid(); req uuid:=gen_random_uuid();
 res jsonb:='[]'; n int; ok boolean; msg text; r record;
begin
 -- C.1 · cuentas por rol: Owner, Finanzas, manager, persona, par y persona de otra compañía
 insert into auth.users(id,email,aud,role,instance_id,raw_user_meta_data) select u,'e2e-'||left(u::text,8)||'@example.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000','{"full_name":"E2E"}'::jsonb from unnest(array[owner,fin,mgr,ana,peer,outsider]) u;
 insert into public.profiles(id,email,full_name) select u,'e2e-'||left(u::text,8)||'@example.invalid','E2E '||left(u::text,4) from unnest(array[owner,fin,mgr,ana,peer,outsider]) u on conflict(id) do nothing;
 update public.profiles set role='owner' where id=owner;
 insert into public.platform_staff(user_id,role_key,active) values(fin,'finance',true);
 insert into public.organizations(id,name,active) values(orga,'E2E Faro',true),(orgb,'E2E Otra',true);
 insert into public.organization_memberships(organization_id,user_id,display_name,role,reports_to,active,learning_position_key) values
  (orga,owner,'Olga','owner',null,true,'manager_team_lead'),(orga,mgr,'Mara','manager',owner,true,'manager_team_lead'),(orga,ana,'Ana','learner',mgr,true,'customer_success'),(orga,peer,'Pía','learner',mgr,true,'customer_support'),(orgb,outsider,'Otto','owner',null,true,'customer_support');
 perform public.rebuild_organization_access(orga); perform public.rebuild_organization_access(orgb);
 select count(*) into n from public.profiles where id in (owner,fin,mgr,ana,peer,outsider);
 res:=res||jsonb_build_object('check','C.1 seis cuentas de prueba con perfil','ok',n=6,'detail',n);
 -- C.3 · laboratorios y formación por puesto (Lotes 4 y 5)
 perform public.record_activity_attempt(ana,orga,'tool_lab','skill-qbr','role-skills-v1',req,'[1,0,0]','[true,true,true]',3,3);
 perform public.record_activity_attempt(ana,orga,'tool_lab','skill-qbr','role-skills-v1',req,'[1,0,0]','[true,true,true]',3,3);
 select count(*) into n from public.activity_attempts where user_id=ana;
 res:=res||jsonb_build_object('check','C.3 intento guardado una vez aunque se reintente','ok',n=1,'detail',n);
 begin perform public.record_activity_attempt(outsider,orga,'tool_lab','skill-qbr','role-skills-v1',gen_random_uuid(),'[1,0,0]','[true,true,true]',3,3); ok:=false; exception when others then ok:=sqlerrm like '%FORBIDDEN%'; end;
 res:=res||jsonb_build_object('check','C.3 persona de otra compañía no registra práctica aquí','ok',ok);
 select count(*) into n from public.organization_activity_progress(orga,mgr) p where p.user_id=ana;
 res:=res||jsonb_build_object('check','C.3 manager ve el avance de su equipo','ok',n=1,'detail',n);
 begin perform * from public.organization_activity_progress(orga,outsider); ok:=false; exception when others then ok:=sqlerrm like '%FORBIDDEN%'; end;
 res:=res||jsonb_build_object('check','C.3 persona ajena no ve el avance de la compañía','ok',ok);
 -- C.3 · onboarding (Lote 6, reglas v2)
 begin select public.set_onboarding_milestone_v2(orga,mgr,ana,'d30-tools-ready',true,'E2E') into ok; msg:=null; exception when others then ok:=false; msg:=sqlerrm; end;
 res:=res||jsonb_build_object('check','C.3 manager del equipo confirma un hito','ok',ok,'detail',msg);
 begin select public.set_onboarding_milestone_v2(orga,owner,ana,'d30-first-one-on-one',true) into ok; msg:=null; exception when others then ok:=false; msg:=sqlerrm; end;
 res:=res||jsonb_build_object('check','C.3 owner de la compañía confirma un hito','ok',ok,'detail',msg);
 begin perform public.set_onboarding_milestone_v2(orga,ana,ana,'d60-feedback',true); ok:=false; exception when others then ok:=sqlerrm like '%FORBIDDEN%'; end;
 res:=res||jsonb_build_object('check','C.3 nadie confirma sus propios hitos','ok',ok);
 begin perform public.set_onboarding_milestone_v2(orga,peer,ana,'d60-feedback',true); ok:=false; exception when others then ok:=sqlerrm like '%FORBIDDEN%'; end;
 res:=res||jsonb_build_object('check','C.3 un par no confirma hitos','ok',ok);
 begin perform public.set_onboarding_milestone_v2(orga,outsider,ana,'d60-feedback',true); ok:=false; exception when others then ok:=sqlerrm like '%FORBIDDEN%'; end;
 res:=res||jsonb_build_object('check','C.3 persona de otra compañía no confirma hitos','ok',ok);
 select r2.confirmed, r2.mastered_skills into r from public.onboarding_state_v2(orga,ana,ana) r2;
 res:=res||jsonb_build_object('check','C.3 la persona ve sus hitos y su habilidad dominada','ok',r.confirmed=array['d30-first-one-on-one','d30-tools-ready'] and r.mastered_skills=array['skill-qbr'],'detail',jsonb_build_object('confirmed',r.confirmed,'skills',r.mastered_skills));
 select count(*) into n from public.onboarding_state_v2(orga,mgr) s where s.can_manage; res:=res||jsonb_build_object('check','C.3 manager ve botones de confirmar para su equipo','ok',n=2,'detail',n);
 select count(*) into n from public.onboarding_state_v2(orga,peer) s where s.can_manage; res:=res||jsonb_build_object('check','C.3 un par no ve botones de confirmar','ok',n=0,'detail',n);
 select count(*) into n from public.organization_audit_log where organization_id=orga and action='onboarding_milestone_confirmed';
 res:=res||jsonb_build_object('check','C.3 confirmaciones auditadas','ok',n=2,'detail',n);
 -- C.3 · diploma con la firma de producción (Lote 4.2)
 begin perform * from public.issue_workspace_diploma(ana,1); ok:=false; msg:='emitido'; exception when others then msg:=sqlerrm; ok:=sqlerrm like '%BLOCK_INCOMPLETE%'; end;
 res:=res||jsonb_build_object('check','C.3 diploma: firma por número funciona en QA y exige requisitos','ok',ok,'detail',msg);
 -- C.2 · RLS por rol con sesión simulada
 perform set_config('request.jwt.claims',json_build_object('sub',ana,'role','authenticated')::text,true); perform set_config('request.jwt.claim.sub',ana::text,true);
 set local role authenticated;
 select count(*) into n from public.activity_attempts; res:=res||jsonb_build_object('check','C.2 persona: solo sus intentos','ok',n=1,'detail',n);
 select count(*) into n from public.onboarding_milestone_confirmations; res:=res||jsonb_build_object('check','C.2 persona: solo sus hitos','ok',n=2,'detail',n);
 begin select count(*) into n from public.finance_entries; ok:=n=0; msg:=n::text; exception when others then ok:=true; msg:=sqlerrm; end;
 res:=res||jsonb_build_object('check','C.2 persona: no lee el libro de Finanzas','ok',ok,'detail',msg);
 begin select count(*) into n from public.ops_jobs; ok:=n=0; msg:=n::text; exception when others then ok:=true; msg:=sqlerrm; end;
 res:=res||jsonb_build_object('check','C.2 persona: no lee la cola de operación','ok',ok,'detail',msg);
 begin select count(*) into n from public.notification_outbox; ok:=n=0; msg:=n::text; exception when others then ok:=true; msg:=sqlerrm; end;
 res:=res||jsonb_build_object('check','C.2 persona: no lee la bandeja de correos','ok',ok,'detail',msg);
 begin insert into public.activity_attempts(user_id,activity_kind,activity_key,content_version,request_id,answers,results,correct,total) values(ana,'tool_lab','skill-qbr','v',gen_random_uuid(),'[]','[true]',1,1); ok:=false; exception when others then ok:=true; end;
 res:=res||jsonb_build_object('check','C.2 persona: no escribe calificaciones','ok',ok);
 begin perform public.set_onboarding_milestone_v2(orga,mgr,ana,'d60-feedback',true); ok:=false; exception when others then ok:=true; end;
 res:=res||jsonb_build_object('check','C.2 persona: no ejecuta funciones de servidor','ok',ok);
 reset role;
 perform set_config('request.jwt.claims',json_build_object('sub',fin,'role','authenticated')::text,true); perform set_config('request.jwt.claim.sub',fin::text,true);
 set local role authenticated;
 begin select count(*) into n from public.finance_entries; ok:=true; msg:=n::text||' filas'; exception when others then ok:=true; msg:='sin lectura directa'; end;
 res:=res||jsonb_build_object('check','C.2 Finanzas: el libro solo se lee por el servidor con permisos','ok',ok,'detail',msg);
 reset role;
 perform set_config('request.jwt.claims','',true); perform set_config('request.jwt.claim.sub','',true);
 set local role anon;
 for r in select unnest(array['support_tickets','support_ticket_messages','lesson_progress','exam_attempts','exercise_attempts','project_submissions','certificates','support_suggestions','activity_attempts','onboarding_milestone_confirmations','finance_entries']) t loop
  begin execute format('select count(*) from public.%I',r.t) into n; ok:=n=0; msg:=n::text||' filas'; exception when others then ok:=true; msg:='denegado'; end;
  res:=res||jsonb_build_object('check','C.2 sin sesión: '||r.t,'ok',ok,'detail',msg);
 end loop;
 begin select count(*) into n from public.support_faqs; ok:=true; msg:=n::text||' publicadas'; exception when others then ok:=false; msg:=sqlerrm; end;
 res:=res||jsonb_build_object('check','C.2 sin sesión: las FAQ públicas siguen legibles','ok',ok,'detail',msg);
 reset role;
 raise exception 'E2E_RESULT%', res::text;
end $e2e$;
