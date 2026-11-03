// Contratación modular: activación tras estado válido, revocación, seats, RLS, aislamiento entre empresas,
// idempotencia de eventos Stripe, auditoría append-only, CRM y backfill sin cargos.
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const db=new PGlite();const U=()=>randomUUID();
const staff=U(),adminA=U(),learnerA=U(),learnerA2=U(),adminB=U(),learnerB=U(),outsider=U(),inactiveA=U(),recorder=U();
const orgA=U(),orgB=U(),orgLegacy=U(),orgTalent=U();
await db.exec(`create role anon;create role authenticated;create role service_role;grant usage on schema public to anon,authenticated,service_role;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create schema codezero_private;
create table auth.users(id uuid primary key);
create table public.profiles(id uuid primary key,role text,status text);
create table public.organizations(id uuid primary key,name text,active boolean not null default true);
create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid,role text,active boolean not null default true,primary key(organization_id,user_id));
create table public.organization_contracts(organization_id uuid primary key references public.organizations(id),reference text,seat_limit int,plan_name text,valid_until timestamptz,active boolean,recorded_by uuid,updated_at timestamptz default now());
create table public.crm_accounts(id uuid primary key default gen_random_uuid(),organization_id uuid,stage text,closed_at timestamptz,lost_reason text,updated_at timestamptz default now());
create table public.talent_finance_subscriptions(organization_id uuid primary key,plan text,status text,stripe_customer_id text,stripe_subscription_id text,price_id text,current_period_end bigint,cancel_at_period_end boolean);`);
for(const [id,role] of [[staff,'admin'],[adminA,'learner'],[learnerA,'learner'],[learnerA2,'learner'],[adminB,'learner'],[learnerB,'learner'],[outsider,'learner'],[inactiveA,'learner'],[recorder,'owner']])await db.query(`insert into profiles values($1,$2,'active')`,[id,role]);
await db.query(`insert into organizations(id,name) values($1,'Acme'),($2,'Beta'),($3,'Legacy'),($4,'TalentCo')`,[orgA,orgB,orgLegacy,orgTalent]);
await db.query(`insert into organization_memberships values($1,$2,'admin',true),($1,$3,'learner',true),($1,$4,'learner',true),($1,$7,'learner',false),($5,$6,'admin',true),($5,$8,'learner',true)`,[orgA,adminA,learnerA,learnerA2,orgB,adminB,inactiveA,learnerB]);
// Contrato legacy vigente y suscripción Talent existentes: deben conservarse.
await db.query(`insert into organization_contracts values($1,'CTR-1',25,'enterprise',now()+interval '90 days',true,$2)`,[orgLegacy,recorder]);
await db.query(`insert into talent_finance_subscriptions values($1,'growth','active','cus_T','sub_T','price_T',extract(epoch from now()+interval '20 days')::bigint,false)`,[orgTalent]);
await db.query(`insert into crm_accounts(organization_id,stage) values($1,'proposal'),($2,'lost')`,[orgA,orgB]);
const before=JSON.stringify((await db.query('select * from organization_contracts')).rows)+JSON.stringify((await db.query('select * from talent_finance_subscriptions')).rows);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261107090000_commercial_modules_entitlements.sql',import.meta.url),'utf8'));
await db.exec(`grant select on all tables in schema public to authenticated;revoke all on public.commercial_stripe_events from authenticated;`);// emula grants por defecto; RLS debe seguir restringiendo
async function as(uid,sql,args=[]){await db.exec('begin');try{await db.query(`select set_config('request.jwt.uid',$1,true)`,[uid??'']);await db.exec('set local role authenticated');const r=await db.query(sql,args);await db.exec('commit');return r.rows;}catch(e){await db.exec('rollback');throw e;}}
const access=(uid,org,e)=>as(uid,`select has_module_access($1,$2) ok`,[org,e]).then(r=>r[0].ok);
let ev=0;const nowS=()=>Math.floor(Date.now()/1000);
const apply=(o)=>db.query(`select commercial_apply_stripe_item($1,'customer.subscription.updated',$2,false,$3,$4,$5,$6,$7,$8,$9,$10,$11,'mxn',$12,$13,$14) r`,
 [o.evt??`evt_${++ev}`,o.created??nowS()+ev,o.org,o.module,o.status,o.qty??1,o.cus??'cus_A',o.sub??'sub_A',o.item,o.price??'price_test',o.amount??10000,o.end??new Date(Date.now()+30*864e5).toISOString(),o.cancel??false,o.grace??null]).then(r=>r.rows[0].r);

// 1. Backfill: conserva contratos y Talent; no altera tablas existentes ni crea datos de cobro.
assert.equal(JSON.stringify((await db.query('select * from organization_contracts')).rows)+JSON.stringify((await db.query('select * from talent_finance_subscriptions')).rows),before);
assert.equal(await access(recorder,orgLegacy,'plan_enterprise'),false,'no miembro ⇒ sin acceso');
const legacy=(await db.query(`select entitlement_key,active from organization_module_entitlements where organization_id=$1 order by 1`,[orgLegacy])).rows;
assert.deepEqual(legacy.map(r=>r.entitlement_key),['company_workspace','plan_enterprise']);
const tal=(await db.query(`select entitlement_key from organization_module_entitlements where organization_id=$1 and active order by 1`,[orgTalent])).rows.map(r=>r.entitlement_key);
assert.deepEqual(tal,['talent_assessment','talent_intelligence','talent_search','talent_tier_growth']);
assert.equal((await db.query(`select count(*)::int n from organization_module_subscriptions where unit_amount_cents is not null`)).rows[0].n,0,'backfill sin importes');

// 2. Un cliente no puede usar módulos no contratados.
assert.equal(await access(learnerA,orgA,'ai_tutor'),false);
// incomplete (pago no confirmado) no activa.
assert.equal(await apply({org:orgA,module:'ai_tutor',status:'incomplete',item:'si_tutor'}),'applied');
assert.equal(await access(learnerA,orgA,'ai_tutor'),false);
// active ⇒ activa para toda la empresa (no por asiento).
await apply({org:orgA,module:'ai_tutor',status:'active',item:'si_tutor'});
assert.equal(await access(learnerA,orgA,'ai_tutor'),true);
assert.equal(await access(inactiveA,orgA,'ai_tutor'),false,'miembro inactivo');
// 3. Aislamiento entre empresas.
assert.equal(await access(learnerB,orgA,'ai_tutor'),false);
assert.equal(await access(learnerB,orgB,'ai_tutor'),false);
assert.equal(await access(outsider,orgA,'ai_tutor'),false);
assert.equal((await as(learnerB,`select * from organization_module_entitlements where organization_id=$1`,[orgA])).length,0);
assert.equal((await as(adminB,`select * from organization_module_subscriptions where organization_id=$1`,[orgA])).length,0);
assert.equal((await as(adminB,`select * from commercial_audit_log where organization_id=$1`,[orgA])).length,0);
assert.equal((await as(learnerA,`select * from organization_module_subscriptions`)).length,0,'precios solo para admins');
assert.ok((await as(adminA,`select * from organization_module_subscriptions where organization_id=$1`,[orgA])).length>=1);
await assert.rejects(()=>as(learnerA,`select * from commercial_stripe_events`));
await assert.rejects(()=>as(adminA,`insert into organization_module_entitlements(organization_id,entitlement_key,valid_until,sources) values($1,'tool_labs',now()+interval '1 year','{x}')`,[orgA]));
await assert.rejects(()=>as(adminA,`select commercial_apply_stripe_item('evt_x','t',1,false,$1,'tool_labs','active',1,'c','s','si_x','p',1,'mxn',now()+interval '1 day',false,null)`,[orgA]));
await assert.rejects(()=>as(adminA,`select commercial_recompute_entitlements($1,'x')`,[orgA]));
// 4. CRM: proposal → won; 'lost' no se toca.
assert.equal((await db.query(`select stage from crm_accounts where organization_id=$1`,[orgA])).rows[0].stage,'won');
// 5. Idempotencia y orden de eventos.
assert.equal(await apply({evt:'evt_dup',org:orgA,module:'tool_labs',status:'active',item:'si_labs'}),'applied');
assert.equal(await apply({evt:'evt_dup',org:orgA,module:'tool_labs',status:'canceled',item:'si_labs'}),'duplicate');
assert.equal(await access(learnerA,orgA,'tool_labs'),true);
assert.equal(await apply({org:orgA,module:'tool_labs',status:'canceled',item:'si_labs',created:1}),'stale');
assert.equal(await access(learnerA,orgA,'tool_labs'),true);
// Ítem de otra empresa no puede secuestrarse.
await assert.rejects(()=>apply({org:orgB,module:'tool_labs',status:'active',item:'si_labs',cus:'cus_B'}),/ITEM_OWNER_MISMATCH/);
// Módulos legacy no pasan por este flujo.
await assert.rejects(()=>apply({org:orgA,module:'talent_growth',status:'active',item:'si_t'}),/MODULE_NOT_COMMERCIAL_V1/);
// 6. Cancelación al fin de periodo: conserva acceso hasta period_end; canceled lo retira.
await apply({org:orgA,module:'tool_labs',status:'active',item:'si_labs',cancel:true});
assert.equal(await access(learnerA,orgA,'tool_labs'),true);
await apply({org:orgA,module:'tool_labs',status:'canceled',item:'si_labs'});
assert.equal(await access(learnerA,orgA,'tool_labs'),false);
// 7. past_due: solo dentro de gracia.
await apply({org:orgA,module:'ai_tutor',status:'past_due',item:'si_tutor',grace:new Date(Date.now()+3*864e5).toISOString()});
assert.equal(await access(learnerA,orgA,'ai_tutor'),true);
await apply({org:orgA,module:'ai_tutor',status:'past_due',item:'si_tutor',grace:null});
assert.equal(await access(learnerA,orgA,'ai_tutor'),false);
await apply({org:orgA,module:'ai_tutor',status:'active',item:'si_tutor'});
// 8. Seats: módulo por asiento requiere asignación y respeta límite.
await apply({org:orgA,module:'technical_teams',status:'active',item:'si_team',qty:5});
assert.equal(await access(learnerA,orgA,'technical_teams'),false,'sin asiento asignado');
await assert.rejects(()=>as(learnerA,`select commercial_assign_seat($1,'technical_teams',$2)`,[orgA,learnerA]),/FORBIDDEN/);
await assert.rejects(()=>as(adminB,`select commercial_assign_seat($1,'technical_teams',$2)`,[orgA,learnerA]),/FORBIDDEN/);
await assert.rejects(()=>as(adminA,`select commercial_assign_seat($1,'technical_teams',$2)`,[orgA,learnerB]),/NOT_A_MEMBER/);
await assert.rejects(()=>as(adminA,`select commercial_assign_seat($1,'tool_labs',$2)`,[orgA,learnerA]),/NOT_CONTRACTED/);
await as(adminA,`select commercial_assign_seat($1,'technical_teams',$2)`,[orgA,learnerA]);
await as(adminA,`select commercial_assign_seat($1,'technical_teams',$2)`,[orgA,learnerA2]);
assert.equal(await access(learnerA,orgA,'technical_teams'),true);
// Downgrade a 1 asiento: retira la asignación más reciente.
await apply({org:orgA,module:'technical_teams',status:'active',item:'si_team',qty:1});
assert.equal(await access(learnerA,orgA,'technical_teams'),true);
assert.equal(await access(learnerA2,orgA,'technical_teams'),false);
await assert.rejects(()=>as(adminA,`select commercial_assign_seat($1,'technical_teams',$2)`,[orgA,learnerA2]),/SEAT_LIMIT_REACHED/);
assert.equal((await as(learnerA2,`select * from organization_module_seats`)).length,0);
// 9. Expiración sin evento Stripe.
await db.query(`update organization_module_subscriptions set current_period_end=now()-interval '1 minute' where stripe_item_id='si_tutor'`);
await db.query(`update organization_module_entitlements set valid_until=now()-interval '1 minute' where organization_id=$1 and entitlement_key='ai_tutor'`,[orgA]);
assert.equal(await access(learnerA,orgA,'ai_tutor'),false);
assert.ok((await db.query(`select commercial_expire_entitlements() n`)).rows[0].n>=1);
assert.equal((await db.query(`select active from organization_module_entitlements where organization_id=$1 and entitlement_key='ai_tutor'`,[orgA])).rows[0].active,false);
// 10. Paquete: routes_all concede todas sus rutas.
await apply({org:orgB,module:'routes_all',status:'active',item:'si_routes',cus:'cus_B',sub:'sub_B'});
assert.equal(await access(learnerB,orgB,'route_customer_success'),true);
assert.equal(await access(learnerA,orgA,'route_customer_success'),false);
assert.equal((await db.query(`select stage from crm_accounts where organization_id=$1`,[orgB])).rows[0].stage,'lost');
// 11. Auditoría append-only y completa.
const actions=(await db.query(`select distinct action from commercial_audit_log`)).rows.map(r=>r.action);
for(const a of ['entitlement_granted','entitlement_revoked','entitlement_adjusted','seat_assigned','subscription_item_active','subscription_item_canceled'])assert.ok(actions.includes(a),a);
await assert.rejects(()=>db.query(`delete from commercial_audit_log`),/AUDIT_APPEND_ONLY/);
await assert.rejects(()=>db.query(`update commercial_audit_log set action='x'`),/AUDIT_APPEND_ONLY/);
// 12. Dashboard solo staff.
await assert.rejects(()=>as(adminA,`select * from commercial_dashboard()`),/FORBIDDEN/);
assert.ok((await as(staff,`select * from commercial_dashboard()`)).length>=4);
console.log('commercial-modules-db-check: OK');
// 13. Rol propio: no revela otras empresas.
assert.equal((await as(adminA,`select commercial_my_role($1) r`,[orgA]))[0].r,'admin');
assert.equal((await as(learnerA,`select commercial_my_role($1) r`,[orgA]))[0].r,'member');
assert.equal((await as(learnerA,`select commercial_my_role($1) r`,[orgB]))[0].r,null);
await db.exec('begin');await db.exec('set local role anon');await assert.rejects(()=>db.query(`select has_module_access($1,'ai_tutor')`,[orgA]),/permission denied/);await db.exec('rollback');
console.log('commercial-modules-db-check (roles): OK');
