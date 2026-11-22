-- PASO 2 · Pegar en el SQL Editor de garciloga-qa DESPUÉS del paso 1.
-- Crea datos ficticios, prueba RLS/RPC como cada rol y TERMINA CON UN ERROR A PROPÓSITO:
-- el error deshace todo (no queda ningún dato de prueba) y su mensaje contiene el resultado.
-- Resultado esperado: "CERT_RESULT pass=N fail=0 | ...". Cualquier "fail>0" lista qué falló.
create or replace function pg_temp.try(p_user uuid, p_role text, p_sql text) returns text
language plpgsql as $f$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text,''), true);
  perform set_config('request.jwt.claims', json_build_object('sub',p_user,'role',p_role)::text, true);
  perform set_config('role', p_role, true);
  begin
    execute p_sql into r;
    perform set_config('role', 'postgres', true);
    return 'OK:' || coalesce(r,'<null>');
  exception when others then
    perform set_config('role', 'postgres', true);
    return 'ERR:' || sqlerrm;
  end;
end $f$;

do $cert$
declare
  adminA uuid := gen_random_uuid(); empA uuid := gen_random_uuid(); subjA uuid := gen_random_uuid();
  adminB uuid := gen_random_uuid(); empB uuid := gen_random_uuid();
  orgA uuid := gen_random_uuid(); orgB uuid := gen_random_uuid();
  cycleA uuid; r text; tok text; tok2 text; inv uuid; case1 jsonb; pass int := 0; fail int := 0; log text := '';
  u uuid; i int; xu uuid; legacy_roster uuid[] := '{}'::uuid[]; legacy_credit uuid;

  qaAdmin uuid := gen_random_uuid(); qaManager uuid := gen_random_uuid(); qaOutsider uuid := gen_random_uuid();
  qaCase jsonb; qaCaseId uuid; qaToken text; qaCycle uuid; qaCredit uuid;
  qaInvite jsonb; qaInviteId uuid; qaGuestToken text; baseline_pass int := 0;

begin
  -- ---------- Datos ficticios (dominio .invalid) ----------
  foreach u in array array[adminA,empA,subjA,adminB,empB] loop
    insert into auth.users(id,email,aud,role,email_confirmed_at) values(u, u||'@cert.invalid','authenticated','authenticated',now());
    insert into public.profiles(id,email,role,status) values(u,u||'@cert.invalid','user','active')
      on conflict (id) do update set status='active';
  end loop;
  insert into public.organizations(id,name) values(orgA,'CERT Org A'),(orgB,'CERT Org B');
  insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
    values(orgA,'CERT-'||orgA,50,'enterprise',now()+interval '1 year',true,adminA),
          (orgB,'CERT-'||orgB,50,'enterprise',now()+interval '1 year',true,adminB)
    on conflict (organization_id) do update set active=true, valid_until=excluded.valid_until;
  insert into public.organization_memberships(organization_id,user_id,display_name,role,active) values
    (orgA,adminA,'Admin A','owner',true),(orgA,empA,'Empleado A','learner',true),(orgA,subjA,'Evaluado A','learner',true),
    (orgB,adminB,'Admin B','owner',true),(orgB,empB,'Empleado B','learner',true);
  -- El guard de QA anterior exige un roster real de 12 antes de abrir el ciclo.
  if to_regprocedure('codezero_private.perf_360_cycle_guard()') is not null
     and to_regclass('public.perf_360_cycle_credits') is not null then
    for i in 1..9 loop
      xu := gen_random_uuid();
      insert into auth.users(id,email,aud,role,email_confirmed_at)
        values(xu,xu||'@cert.invalid','authenticated','authenticated',now());
      insert into public.profiles(id,email,role,status) values(xu,xu||'@cert.invalid','user','active') on conflict (id) do update set status='active';
      insert into public.organization_memberships(organization_id,user_id,display_name,role,active)
        values(orgA,xu,'Fixture legado '||i,'learner',true);
      legacy_roster := array_append(legacy_roster,xu);
    end loop;
  end if;
  perform public.rebuild_organization_access(orgA); perform public.rebuild_organization_access(orgB);
  -- Licencia de operador de Screening (20261121090000) para A y B.
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources)
   select o,'screening',0,'infinity'::timestamptz,true,array['manual_cert'] from unnest(array[orgA,orgB]) o
   on conflict (organization_id,entitlement_key) do update set active=true,valid_until='infinity',sources=array['manual_cert'];
  -- performance_reviews lo concede el trigger de 20261104112000 a cada organización nueva.
  -- En QA puede existir el guard anterior: exige un crédito LEGADO consumido
  -- antes de abrir el ciclo 360. Solo se crea como fixture ficticia y se revierte
  -- con la excepción CERT_RESULT. En producción sin guard se usa la ruta original.
  if to_regprocedure('codezero_private.perf_360_cycle_guard()') is not null
     and to_regclass('public.perf_360_cycle_credits') is not null then
    insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,created_by,review_mode)
      values(orgA,'CERT ciclo 360',current_date-1,current_date+10,'draft',adminA,'360') returning id into cycleA;
    r := pg_temp.try(adminA,'authenticated',
      format('select public.perf_360_set_roster(%L,%L::uuid[])::text',
        cycleA,array[adminA,empA,subjA]||legacy_roster));
    if r <> 'OK:12' then raise exception 'CERT_FIXTURE_ROSTER: %', r; end if;
    execute format($legacy$
      insert into public.perf_360_cycle_credits
        (organization_id,source,package_key,capacity,period_year,status)
      values (%L,'purchase_managed','team',12,extract(year from now())::integer,'available')
      returning id
    $legacy$, orgA) into legacy_credit;
    r := pg_temp.try(adminA,'authenticated',
      format('select public.perf_360_open_cycle(%L,%L)::text', cycleA,legacy_credit));
    if r not like 'OK:%' then raise exception 'CERT_FIXTURE_OPEN: %', r; end if;
    -- Volvemos a 3 miembros activos para probar que no se puede fingir un roster de 30.
    update public.organization_memberships set active=false
      where organization_id=orgA and user_id=any(legacy_roster);
    perform public.rebuild_organization_access(orgA);
  else
    insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,created_by,review_mode)
      values(orgA,'CERT ciclo 360',current_date-1,current_date+10,'open',adminA,'360') returning id into cycleA;
  end if;

  -- ---------- Evaluaciones externas ----------
  r := pg_temp.try(adminA,'authenticated',format($q$select public.perf_external_invite_create(%L,%L,'cliente1@cert.invalid','client',7)::text$q$,cycleA,subjA));
  if r like 'OK:%' then pass:=pass+1; tok := (substr(r,4)::jsonb)->>'token'; inv := ((substr(r,4)::jsonb)->>'invitationId')::uuid;
  else fail:=fail+1; log:=log||' [admin crea invitación] '||r; end if;

  r := pg_temp.try(empA,'authenticated',format($q$select public.perf_external_invite_create(%L,%L,'x@cert.invalid','client',7)::text$q$,cycleA,subjA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado no invita] '||r; end if;

  r := pg_temp.try(adminB,'authenticated',format($q$select public.perf_external_invite_create(%L,%L,'y@cert.invalid','client',7)::text$q$,cycleA,subjA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [org B no invita en A] '||r; end if;

  r := pg_temp.try(adminA,'authenticated',$q$select count(*)::text from public.perf_external_invitations where guest_email like '%@cert.invalid'$q$);
  if r = 'OK:1' then pass:=pass+1; else fail:=fail+1; log:=log||' [RLS admin A ve invitación (D1)] '||r; end if;

  r := pg_temp.try(adminB,'authenticated',$q$select count(*)::text from public.perf_external_invitations where guest_email like '%@cert.invalid'$q$);
  if r = 'OK:0' then pass:=pass+1; else fail:=fail+1; log:=log||' [RLS admin B no ve A] '||r; end if;

  r := pg_temp.try(adminA,'authenticated',$q$select count(*)::text from public.perf_external_submissions$q$);
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [nadie lee respuestas individuales] '||r; end if;

  r := pg_temp.try(null,'anon',$q$select count(*)::text from public.perf_external_invitations$q$);
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [anon sin tablas] '||r; end if;

  r := pg_temp.try(null,'anon',format($q$select public.perf_external_invitation_preview(%L)->>'subject'$q$,tok));
  if r = 'OK:Evaluado A' then pass:=pass+1; else fail:=fail+1; log:=log||' [anon preview] '||r; end if;

  r := pg_temp.try(null,'anon',format($q$select public.perf_external_submit(%L,'{"communication":4,"collaboration":5,"delivery":3,"professionalism":4}'::jsonb,null)::text$q$,tok));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [anon responde] '||r; end if;

  r := pg_temp.try(null,'anon',format($q$select public.perf_external_submit(%L,'{"communication":4,"collaboration":5,"delivery":3,"professionalism":4}'::jsonb,null)::text$q$,tok));
  if r like 'ERR:%FEEDBACK_INVITE_INVALID%' then pass:=pass+1; else fail:=fail+1; log:=log||' [token de un solo uso] '||r; end if;

  -- dos respuestas más (3 en total) con el ciclo abierto: el resumen NO debe mostrar promedios (D7)
  for i in 2..3 loop
    r := pg_temp.try(adminA,'authenticated',format($q$select public.perf_external_invite_create(%L,%L,%L,'vendor',7)::text$q$,cycleA,subjA,'c'||i||'@cert.invalid'));
    tok2 := (substr(r,4)::jsonb)->>'token';
    perform pg_temp.try(null,'anon',format($q$select public.perf_external_submit(%L,'{"communication":1,"collaboration":1,"delivery":1,"professionalism":1}'::jsonb,null)::text$q$,tok2));
  end loop;
  r := pg_temp.try(adminA,'authenticated',format($q$select (x->>'visible')||':'||coalesce(x->>'reason','')||':'||coalesce(x->>'averages','none') from public.perf_external_summary(%L,%L) x$q$,cycleA,subjA));
  if r = 'OK:false:cycle_open:none' then pass:=pass+1; else fail:=fail+1; log:=log||' [sin promedios con ciclo abierto (D7)] '||r; end if;

  update public.perf_review_cycles set state='closed' where id=cycleA;
  r := pg_temp.try(adminA,'authenticated',format($q$select public.perf_external_summary(%L,%L)->>'responseCount'$q$,cycleA,subjA));
  if r = 'OK:3' then pass:=pass+1; else fail:=fail+1; log:=log||' [promedios con ciclo cerrado y 3 respuestas] '||r; end if;
  r := pg_temp.try(empA,'authenticated',format($q$select public.perf_external_summary(%L,%L)::text$q$,cycleA,subjA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado no ve resumen] '||r; end if;
  update public.perf_review_cycles set state='open' where id=cycleA;

  r := pg_temp.try(adminA,'authenticated',format($q$select public.perf_external_invite_create(%L,%L,'c9@cert.invalid','other',7)::text$q$,cycleA,subjA));
  inv := ((substr(r,4)::jsonb)->>'invitationId')::uuid; tok2 := (substr(r,4)::jsonb)->>'token';
  r := pg_temp.try(adminB,'authenticated',format($q$select public.perf_external_invite_revoke(%L)::text$q$,inv));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [org B no revoca] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',format($q$select public.perf_external_invite_revoke(%L)::text$q$,inv));
  r := pg_temp.try(null,'anon',format($q$select coalesce(public.perf_external_invitation_preview(%L)::text,'null')$q$,tok2));
  if r = 'OK:null' then pass:=pass+1; else fail:=fail+1; log:=log||' [token revocado inservible] '||r; end if;

  -- ---------- Screening ----------
  r := pg_temp.try(adminA,'authenticated',format($q$select public.screening_case_create(%L,'Ana Cert','ana@cert.invalid','Analista')::text$q$,orgA));
  if r like 'OK:%' then pass:=pass+1; case1 := substr(r,4)::jsonb; else fail:=fail+1; log:=log||' [admin crea caso] '||r; end if;

  r := pg_temp.try(empA,'authenticated',format($q$select public.screening_case_create(%L,'X Cert','x@cert.invalid','Analista')::text$q$,orgA));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado no crea caso] '||r; end if;

  r := pg_temp.try(adminB,'authenticated',format($q$select count(*)::text from public.screening_cases where id=%L$q$,case1->>'caseId'));
  if r = 'OK:0' then pass:=pass+1; else fail:=fail+1; log:=log||' [RLS org B no ve caso] '||r; end if;

  r := pg_temp.try(adminA,'authenticated',format($q$select public.screening_check_update(%L,'identity','in_review',null,null)::text$q$,case1->>'caseId'));
  if r like 'ERR:%SCREENING_CONSENT_REQUIRED%' then pass:=pass+1; else fail:=fail+1; log:=log||' [sin consentimiento no se verifica] '||r; end if;

  r := pg_temp.try(null,'anon',format($q$select public.screening_candidate_consent(%L,'grant')::text$q$,case1->>'consentToken'));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [candidata otorga] '||r; end if;

  r := pg_temp.try(adminA,'authenticated',$q$update public.screening_audit_events set summary='x' where false returning 1$q$);
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [bitácora inmutable] '||r; end if;

  update public.screening_cases set consent_link_expires_at=now()-interval '1 minute' where id=(case1->>'caseId')::uuid;
  r := pg_temp.try(null,'anon',format($q$select public.screening_candidate_consent(%L,'withdraw')::text$q$,case1->>'consentToken'));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [retiro tras vencer enlace (D9)] '||r; end if;

  r := pg_temp.try(adminA,'authenticated',format($q$select public.screening_check_update(%L,'identity','in_review',null,null)::text$q$,case1->>'caseId'));
  if r like 'ERR:%SCREENING_CONSENT_REQUIRED%' then pass:=pass+1; else fail:=fail+1; log:=log||' [tras retiro no se verifica] '||r; end if;

  -- ---------- Evidencias privadas y supresión (20261120090000) ----------
  r := pg_temp.try(adminA,'authenticated',format($q$select public.screening_case_create(%L,'Eva Cert','eva@cert.invalid','Analista')::text$q$,orgA));
  case1 := substr(r,4)::jsonb;
  perform pg_temp.try(null,'anon',format($q$select public.screening_candidate_consent(%L,'grant')::text$q$,case1->>'consentToken'));
  r := pg_temp.try(adminB,'authenticated',format($q$select public.screening_evidence_register(%L,'identity','ine.pdf','application/pdf',2048)::text$q$,case1->>'caseId'));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [org B no sube evidencia] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',format($q$select public.screening_evidence_register(%L,'identity','ine.pdf','application/pdf',2048)::text$q$,case1->>'caseId'));
  if r like 'OK:%objectPath%' then pass:=pass+1; inv := ((substr(r,4)::jsonb)->>'fileId')::uuid; else fail:=fail+1; log:=log||' [admin reserva evidencia] '||r; end if;
  perform pg_temp.try(adminA,'authenticated',format($q$select public.screening_evidence_confirm(%L,true)::text$q$,inv));
  r := pg_temp.try(adminB,'authenticated',format($q$select public.screening_evidence_download(%L)::text$q$,inv));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [org B no descarga] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',format($q$select public.screening_case_redact(%L)::text$q$,case1->>'caseId'));
  if r like 'ERR:%SCREENING_REDACTION_NOT_ALLOWED%' then pass:=pass+1; else fail:=fail+1; log:=log||' [no se suprime con consentimiento vigente] '||r; end if;
  perform pg_temp.try(null,'anon',format($q$select public.screening_candidate_consent(%L,'withdraw')::text$q$,case1->>'consentToken'));
  r := pg_temp.try(adminA,'authenticated',format($q$select jsonb_array_length(public.screening_case_redact(%L)->'objectPaths')::text$q$,case1->>'caseId'));
  if r = 'OK:1' then pass:=pass+1; else fail:=fail+1; log:=log||' [supresión tras retiro devuelve archivos] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',format($q$select candidate_name from public.screening_cases where id=%L$q$,case1->>'caseId'));
  if r = 'OK:Datos retirados' then pass:=pass+1; else fail:=fail+1; log:=log||' [identidad suprimida] '||r; end if;

  -- ---------- Ciclos 360: roster real, créditos y licencia (20261121090000) ----------
  update public.organization_contracts set plan_name='growth', seat_limit=50 where organization_id=orgA;
  r := pg_temp.try(adminA,'authenticated',format($q$select public.perf_360_claim_included_cycle(%L,30)::text$q$,cycleA));
  if r like 'ERR:%360_GROUP_MIN_12%' then pass:=pass+1; else fail:=fail+1; log:=log||' [roster real de 3 personas: mínimo 12, se ignora el 30 escrito] '||r; end if;
  for i in 1..27 loop
    xu := gen_random_uuid();
    insert into auth.users(id,email,aud,role,email_confirmed_at) values(xu, xu||'@cert.invalid','authenticated','authenticated',now());
    insert into public.profiles(id,email,role,status) values(xu,xu||'@cert.invalid','user','active') on conflict (id) do update set status='active';
    insert into public.organization_memberships(organization_id,user_id,display_name,role,active) values(orgA,xu,'Roster '||i,'learner',true);
  end loop;
  perform public.rebuild_organization_access(orgA);
  r := pg_temp.try(adminA,'authenticated',format($q$select x->>'charge'||':'||(x->>'evaluated')||':'||(x->>'source') from public.perf_360_claim_included_cycle(%L,99) x$q$,cycleA));
  if r = 'OK:false:30:plan' then pass:=pass+1; else fail:=fail+1; log:=log||' [Growth incluye ciclo sin cobro con roster 30] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',format($q$select (public.perf_360_claim_included_cycle(%L,30))->>'reason'$q$,cycleA));
  if r = 'OK:already_claimed' then pass:=pass+1; else fail:=fail+1; log:=log||' [sin doble consumo] '||r; end if;
  r := pg_temp.try(adminB,'authenticated',format($q$select public.perf_360_claim_included_cycle(%L,30)::text$q$,cycleA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [org B no reclama ciclo de A] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',format($q$select public.perf_360_credit_grant(%L,'corporate','manual_owner','cert-credit-1')::text$q$,orgA));
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [créditos: alta solo service_role] '||r; end if;
  update public.organization_module_entitlements set active=false where organization_id=orgB and entitlement_key='screening';
  r := pg_temp.try(adminB,'authenticated',format($q$select public.screening_case_create(%L,'Sin Licencia','sl@cert.invalid','Analista')::text$q$,orgB));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin sin licencia de Screening bloqueado] '||r; end if;
  update public.organization_module_entitlements set active=true where organization_id=orgB and entitlement_key='screening';
  r := pg_temp.try(adminA,'authenticated',$q$select array_length(public.commercial_plan_effective_entitlements('complete'),1)::text$q$);
  if r = 'OK:7' then pass:=pass+1; else fail:=fail+1; log:=log||' [Complete hereda 7 derechos] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',$q$select public.screening_retention_sweep(30,50)::text$q$);
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [barrido solo service_role] '||r; end if;

  -- ---------- Derechos por plan y checkout de prueba (20261120110000/120000) ----------
  update public.organization_contracts set plan_name='growth', active=true, valid_until=now()+interval '1 year' where organization_id=orgA;
  r := (select coalesce(bool_and(active)::text,'none') from public.organization_module_entitlements
        where organization_id=orgA and entitlement_key in ('time_off','talent') and 'plan:growth'=any(sources));
  if r = 'true' then pass:=pass+1; else fail:=fail+1; log:=log||' [Growth concede derechos plan:growth] '||r; end if;
  update public.organization_contracts set active=false where organization_id=orgA;
  r := (select coalesce(bool_or(active)::text,'none') from public.organization_module_entitlements where organization_id=orgA and entitlement_key='talent');
  if r = 'false' then pass:=pass+1; else fail:=fail+1; log:=log||' [contrato suspendido revoca derechos] '||r; end if;
  update public.organization_contracts set active=true where organization_id=orgB;
  r := pg_temp.try(adminB,'authenticated',format($q$select public.commercial_plan_test_order_create(%L,'core',10,gen_random_uuid())::text$q$,orgB));
  if r like 'ERR:%LEGACY_CONTRACT_MIGRATION_REQUIRED%' then pass:=pass+1; else fail:=fail+1; log:=log||' [contrato legado bloquea checkout] '||r; end if;
  r := pg_temp.try(adminA,'authenticated',$q$select public.commercial_plan_test_apply('evt_x','t',gen_random_uuid(),'sub_x','paid',now()+interval '1 year')::text$q$);
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [aplicar evento solo service_role] '||r; end if;

  -- Usuarios QA efímeros con membresías reales: admin, manager y outsider.
  -- Se revierte todo al final, incluidos auth.users, suscripciones, casos y tokens.
  baseline_pass := pass;
  foreach u in array array[qaAdmin,qaManager,qaOutsider] loop
    insert into auth.users(id,email,aud,role,email_confirmed_at)
      values(u,u||'@roles.example.invalid','authenticated','authenticated',now());
    insert into public.profiles(id,email,role,status)
      values(u,u||'@roles.example.invalid','user','active')
      on conflict(id) do update set status='active';
  end loop;
  -- El guard de capacidad exige contrato vigente antes de incorporar los roles.
  update public.organization_contracts set active=true,plan_name='enterprise',valid_until=now()+interval '1 year'
    where organization_id=orgA;
  insert into public.organization_memberships(organization_id,user_id,display_name,role,active)
  values(orgA,qaAdmin,'QA Admin temporal','admin',true),
        (orgA,qaManager,'QA Gerente temporal','manager',true);
  update public.organization_memberships set active=true
    where organization_id=orgA and user_id=any(legacy_roster);
  perform public.rebuild_organization_access(orgA);
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources)
    values(orgA,'screening',0,'infinity'::timestamptz,true,array['manual_cert'])
    on conflict(organization_id,entitlement_key) do update
    set seat_limit=0,valid_until='infinity',active=true,sources=array['manual_cert'];

  r := pg_temp.try(adminA,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner permitido screening] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin permitido screening] '||left(r,180); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:false' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager bloqueado screening] '||left(r,180); end if;

  r := pg_temp.try(empA,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:false' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado bloqueado screening] '||left(r,180); end if;

  r := pg_temp.try(qaOutsider,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:false' then pass:=pass+1; else fail:=fail+1; log:=log||' [usuario sin membresia bloqueado] '||left(r,180); end if;

  r := pg_temp.try(adminB,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:false' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner empresa B bloqueado A] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.screening_case_create(%L,'Candidata QA ficticia','candidata@roles.example.invalid','Analista QA')::text$t$,orgA));
  if r like 'OK:%' then
    qaCase := substr(r,4)::jsonb; qaCaseId := (qaCase->>'caseId')::uuid; qaToken := qaCase->>'consentToken';
    if char_length(qaToken)=64 then pass:=pass+1; else fail:=fail+1; log:=log||' [admin token incorrecto]'; end if;
  else fail:=fail+1; log:=log||' [admin crea expediente] '||left(r,180); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select public.screening_case_create(%L,'Fake Manager','manager@roles.example.invalid','Analista QA')::text$t$,orgA));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager no crea expediente] '||left(r,180); end if;

  r := pg_temp.try(empA,'authenticated',format($t$select public.screening_case_create(%L,'Fake Employee','employee@roles.example.invalid','Analista QA')::text$t$,orgA));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado no crea expediente] '||left(r,180); end if;

  r := pg_temp.try(qaOutsider,'authenticated',format($t$select public.screening_case_create(%L,'Fake Other','other@roles.example.invalid','Analista QA')::text$t$,orgA));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [outsider no crea expediente] '||left(r,180); end if;

  r := pg_temp.try(adminB,'authenticated',format($t$select public.screening_case_create(%L,'Fake Cross','cross@roles.example.invalid','Analista QA')::text$t$,orgA));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner B no crea expediente A] '||left(r,180); end if;

  r := pg_temp.try(adminA,'authenticated',format($t$select count(*)::text from public.screening_cases where id=%L$t$,qaCaseId));
  if r = 'OK:1' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner ve caso] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select count(*)::text from public.screening_cases where id=%L$t$,qaCaseId));
  if r = 'OK:1' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin ve caso] '||left(r,180); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select count(*)::text from public.screening_cases where id=%L$t$,qaCaseId));
  if r = 'OK:0' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager no ve caso] '||left(r,180); end if;

  r := pg_temp.try(empA,'authenticated',format($t$select count(*)::text from public.screening_cases where id=%L$t$,qaCaseId));
  if r = 'OK:0' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado no ve caso] '||left(r,180); end if;

  r := pg_temp.try(qaOutsider,'authenticated',format($t$select count(*)::text from public.screening_cases where id=%L$t$,qaCaseId));
  if r = 'OK:0' then pass:=pass+1; else fail:=fail+1; log:=log||' [outsider no ve caso] '||left(r,180); end if;

  r := pg_temp.try(adminB,'authenticated',format($t$select count(*)::text from public.screening_cases where id=%L$t$,qaCaseId));
  if r = 'OK:0' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner B no ve caso A] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',$t$select count(*)::text from public.screening_cases$t$);
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [anon no lee tabla screening] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',format($t$select (public.screening_consent_preview(%L)->>'role')::text$t$,qaToken));
  if r = 'OK:Analista QA' then pass:=pass+1; else fail:=fail+1; log:=log||' [candidata preview limitado] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',$t$select public.screening_consent_preview(repeat('0',64))::text$t$);
  if r = 'OK:<null>' then pass:=pass+1; else fail:=fail+1; log:=log||' [token incorrecto no expone caso] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.screening_check_update(%L,'identity','verified','official_portal','Documento QA autorizado')::text$t$,qaCaseId));
  if r like 'ERR:%SCREENING_CONSENT_REQUIRED%' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin no verifica sin consent] '||left(r,180); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select public.screening_check_update(%L,'identity','verified','official_portal','Documento QA autorizado')::text$t$,qaCaseId));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager no verifica ni antes consent] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',format($t$select public.screening_candidate_consent(%L,'grant')::text$t$,qaToken));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [candidata consiente anon] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.screening_check_update(%L,'identity','verified','official_portal','Identidad revisada en QA')::text$t$,qaCaseId));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin verifica con consent] '||left(r,180); end if;

  r := pg_temp.try(adminA,'authenticated',format($t$select public.screening_check_update(%L,'references','inconclusive','reference_contact','Referencia ficticia')::text$t$,qaCaseId));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner verifica con consent] '||left(r,180); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select public.screening_check_update(%L,'identity','verified','official_portal','Documento QA autorizado')::text$t$,qaCaseId));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager no actualiza caso] '||left(r,180); end if;

  r := pg_temp.try(empA,'authenticated',format($t$select public.screening_check_update(%L,'identity','verified','official_portal','Documento QA autorizado')::text$t$,qaCaseId));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado no actualiza caso] '||left(r,180); end if;

  r := pg_temp.try(qaOutsider,'authenticated',format($t$select public.screening_check_update(%L,'identity','verified','official_portal','Documento QA autorizado')::text$t$,qaCaseId));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [outsider no actualiza caso] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',format($t$select public.screening_candidate_consent(%L,'withdraw')::text$t$,qaToken));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [candidata retira consent] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.screening_check_update(%L,'identity','verified','official_portal','Documento QA autorizado')::text$t$,qaCaseId));
  if r like 'ERR:%SCREENING_CONSENT_REQUIRED%' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin no verifica tras retiro] '||left(r,180); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select public.screening_case_redact(%L)::text$t$,qaCaseId));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager no puede redactar] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select jsonb_typeof(public.screening_case_redact(%L))::text$t$,qaCaseId));
  if r = 'OK:object' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin redacta tras retiro] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select candidate_name from public.screening_cases where id=%L$t$,qaCaseId));
  if r = 'OK:Datos retirados' then pass:=pass+1; else fail:=fail+1; log:=log||' [identidad borrada tras retiro] '||left(r,180); end if;

  -- Seat por operador: un admin asignado puede operar, owner sin seat no;
  -- luego revocamos seat y el acceso desaparece inmediatamente.
  update public.organization_module_entitlements set seat_limit=1 where organization_id=orgA and entitlement_key='screening';
  delete from public.organization_module_seats where organization_id=orgA and entitlement_key='screening';
  insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by)
    values(orgA,'screening',qaAdmin,adminA);

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin con seat permitido] '||left(r,180); end if;

  r := pg_temp.try(adminA,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:false' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner sin seat denegado] '||left(r,180); end if;

  r := pg_temp.try(adminA,'authenticated',format($t$select public.screening_case_create(%L,'Sin Seat','sinseat@roles.example.invalid','Analista QA')::text$t$,orgA));
  if r like 'ERR:%SCREENING_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner sin seat no crea caso] '||left(r,180); end if;

  delete from public.organization_module_seats where organization_id=orgA and entitlement_key='screening' and user_id=qaAdmin;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select codezero_private.screening_is_admin(%L)::text$t$,orgA));
  if r = 'OK:false' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin seat revocado bloqueado] '||left(r,180); end if;

  update public.organization_module_entitlements set seat_limit=0 where organization_id=orgA and entitlement_key='screening';

  -- Invitados externos sobre un ciclo de grupo 360 (roster real, no número escrito).
  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.perf_360_create_draft_cycle(%L,'Ciclo QA roles',current_date-1,current_date+10)::text$t$,orgA));
  if r like 'OK:%' then pass:=pass+1; qaCycle:=substr(r,4)::uuid;
  else fail:=fail+1; log:=log||' [admin crea ciclo 360] '||left(r,120); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select public.perf_360_create_draft_cycle(%L,'Ciclo Manager',current_date-1,current_date+10)::text$t$,orgA));
  if r like 'ERR:%PERF360_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager no crea ciclo 360] '||left(r,180); end if;

  r := pg_temp.try(qaOutsider,'authenticated',format($t$select public.perf_360_create_draft_cycle(%L,'Ciclo Outsider',current_date-1,current_date+10)::text$t$,orgA));
  if r like 'ERR:%PERF360_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [outsider no crea ciclo 360] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.perf_360_set_roster(%L,%L::uuid[])::text$t$,qaCycle,array[adminA,empA,subjA]||legacy_roster));
  if r = 'OK:12' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin establece roster real 12] '||left(r,180); end if;

  insert into public.perf_360_cycle_credits(organization_id,source,package_key,capacity,period_year,status)
  values(orgA,'purchase_managed','team',12,extract(year from current_date)::integer,'available')
  returning id into qaCredit;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.perf_360_open_cycle(%L,%L)::text$t$,qaCycle,qaCredit));
  if r like 'OK:%' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin abre ciclo 360 12] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',format($t$select public.perf_external_invite_create(%L,%L,'proveedor@roles.example.invalid','vendor',7)::text$t$,qaCycle,subjA));
  if r like 'OK:%' then
    qaInvite:=substr(r,4)::jsonb; qaInviteId:=(qaInvite->>'invitationId')::uuid; qaGuestToken:=qaInvite->>'token';
    if char_length(qaGuestToken)=64 then pass:=pass+1; else fail:=fail+1; log:=log||' [token invitado incorrecto]'; end if;
  else fail:=fail+1; log:=log||' [admin invita proveedor] '||left(r,180); end if;

  r := pg_temp.try(qaManager,'authenticated',format($t$select public.perf_external_invite_create(%L,%L,'manager@roles.example.invalid','vendor',7)::text$t$,qaCycle,subjA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [manager no invita proveedor] '||left(r,180); end if;

  r := pg_temp.try(empA,'authenticated',format($t$select public.perf_external_invite_create(%L,%L,'employee@roles.example.invalid','vendor',7)::text$t$,qaCycle,subjA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [empleado no invita proveedor] '||left(r,180); end if;

  r := pg_temp.try(qaOutsider,'authenticated',format($t$select public.perf_external_invite_create(%L,%L,'outsider@roles.example.invalid','vendor',7)::text$t$,qaCycle,subjA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [outsider no invita proveedor] '||left(r,180); end if;

  r := pg_temp.try(adminB,'authenticated',format($t$select public.perf_external_invite_create(%L,%L,'ownerb@roles.example.invalid','vendor',7)::text$t$,qaCycle,subjA));
  if r like 'ERR:%FEEDBACK_FORBIDDEN%' then pass:=pass+1; else fail:=fail+1; log:=log||' [owner B no invita sobre org A] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',format($t$select (public.perf_external_invitation_preview(%L)->>'type')::text$t$,qaGuestToken));
  if r = 'OK:vendor' then pass:=pass+1; else fail:=fail+1; log:=log||' [invitado anon preview vendor] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',format($t$select public.perf_external_submit(%L,%L::jsonb,'Evaluacion QA')::text$t$,qaGuestToken,'{"communication":5,"collaboration":4,"delivery":5,"professionalism":4}'));
  if r = 'OK:true' then pass:=pass+1; else fail:=fail+1; log:=log||' [invitado anon responde 360] '||left(r,180); end if;

  r := pg_temp.try(null,'anon',format($t$select public.perf_external_submit(%L,%L::jsonb,'Duplicado')::text$t$,qaGuestToken,'{"communication":5,"collaboration":4,"delivery":5,"professionalism":4}'));
  if r like 'ERR:%FEEDBACK_INVITE_INVALID%' then pass:=pass+1; else fail:=fail+1; log:=log||' [invitado no duplica respuesta] '||left(r,180); end if;

  r := pg_temp.try(qaAdmin,'authenticated',$t$select count(*)::text from public.perf_external_submissions$t$);
  if r like 'ERR:%permission denied%' then pass:=pass+1; else fail:=fail+1; log:=log||' [admin no lee respuesta individual] '||left(r,180); end if;
  raise exception 'QA_ROLE_MATRIX_RESULT baseline_pass=% extra_pass=% total_pass=% fail=% |%', baseline_pass, pass-baseline_pass, pass, fail, coalesce(nullif(log,''),' todo OK; datos revertidos');
end $cert$;
