// Prueba aislada con Postgres/PGlite del recorrido real: comunicado -> bandeja -> trigger M2 -> cola FCM.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const db=new PGlite(), U=()=>randomUUID();
const owner=U(),manager=U(),learner=U(),other=U(),orgA=U(),orgB=U();
const from=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
grant usage on schema public to anon,authenticated,service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated,service_role;
create schema codezero_private;
create table public.profiles(id uuid primary key,role text,status text,deleted_at timestamptz);
create table public.organizations(id uuid primary key,name text,active boolean not null default true);
create table public.organization_memberships(organization_id uuid references organizations,user_id uuid,role text,active boolean not null default true,primary key(organization_id,user_id));
create table public.organization_teams(id uuid primary key,organization_id uuid not null);
create table public.organization_team_members(organization_id uuid,team_id uuid,user_id uuid,primary key(organization_id,team_id,user_id));
create table public.user_inbox_notifications(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles,
 dedupe_key text not null,category text not null,title text not null,href text not null,
 created_at timestamptz default now(),unique(user_id,dedupe_key));
create table public.mobile_devices(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles,
 platform text not null,installation_id text unique,push_token text,push_categories text[] not null default '{}',
 revoked_at timestamptz);
grant all on public.user_inbox_notifications,public.mobile_devices to service_role;
`);
await db.query('insert into profiles values($1,$2,$3,null),($4,$5,$6,null),($7,$8,$9,null),($10,$11,$12,null)',[
 owner,'owner','active',manager,'learner','active',learner,'learner','active',other,'learner','active']);
await db.query("insert into organizations(id,name) values($1,'A'),($2,'B')",[orgA,orgB]);
await db.query("insert into organization_memberships values($1,$2,'manager',true),($1,$3,'learner',true),($4,$5,'learner',true)",[orgA,manager,learner,orgB,other]);
await db.query("insert into mobile_devices(user_id,platform,installation_id,push_token,push_categories) values($1,'android','a',$4,array['operations']),($2,'android','b',$5,array['study']),($3,'android','c',$6,array['operations'])",[
 manager,learner,other,'a'.repeat(40),'b'.repeat(40),'c'.repeat(40)]);
await db.exec(from('supabase/migrations/20261106090000_global_announcements.sql'));
const mobile=from('supabase/migrations/20261025150000_mobile_server_integrations.sql');
const start=mobile.indexOf('create table public.mobile_push_outbox(');
const end=mobile.indexOf('create function public.mobile_push_claim(');
assert.ok(start>=0&&end>start,'M2 mobile outbox/trigger present');
await db.exec(mobile.slice(start,end)); // tablas + trigger de producción
await db.exec('grant all on public.mobile_push_outbox to service_role');
await db.exec(from('supabase/migrations/20261107110000_announcement_mobile_push.sql'));

async function as(role,uid,sql,args=[]){
 await db.exec('begin');
 try{
  await db.query("select set_config('request.jwt.uid',$1,true)",[uid??'']);
  await db.exec('set local role '+role);
  const result=(await db.query(sql,args)).rows;
  await db.exec('commit');return result;
 }catch(e){await db.exec('rollback');throw e;}
}
const worker=(sql,args=[])=>as('service_role',null,sql,args);
const save=(payload)=>as('authenticated',owner,"select public.announcement_save(null,$1::jsonb,null) id",[JSON.stringify({kind:'maintenance',title:'Aviso de mantenimiento',body:'Mensaje de prueba',priority:'warning',...payload})]).then(r=>r[0].id);
const status=(id,s)=>as('authenticated',owner,'select public.announcement_set_status($1,$2)',[id,s]);
const count=async()=>Number((await db.query('select count(*)::int n from public.user_inbox_notifications')).rows[0].n);
const queue=async()=>Number((await db.query('select count(*)::int n from public.mobile_push_outbox')).rows[0].n);

// Exclusividad: el trabajador es el único emisor del lote push.
await assert.rejects(()=>as('authenticated',manager,'select public.announcement_push_due(10)'),/permission denied|FORBIDDEN/);
const scoped=await save({organization_id:orgA,audience_roles:['manager']});
const scheduled=await save({starts_at:new Date(Date.now()+3600e3).toISOString(),audience_user_ids:[manager]});
const noConsent=await save({audience_user_ids:[learner]});
for(const id of [scoped,scheduled,noConsent])await status(id,'published');
assert.equal((await worker('select public.announcement_push_due(100) n'))[0].n,1,'solo gerente A; fecha futura y ausencia de opt-in excluidos');
assert.equal(await count(),1);assert.equal(await queue(),1);
assert.equal((await worker('select public.announcement_push_due(100) n'))[0].n,0,'sin duplicados por reintento');
const first=await worker('select id,category,href from public.mobile_push_claim(20)');
assert.equal(first.length,1);assert.equal(first[0].category,'operations');assert.equal(first[0].href,'/notifications');
console.log('PASS audiencia, calendario, opt-in, trigger nativo, claim, idempotencia, permisos');

// Anuncios cancelados antes de reclamar el mensaje no salen al proveedor.
const cancelled=await save({audience_user_ids:[manager,other]});
await status(cancelled,'published');
assert.equal((await worker('select public.announcement_push_due(100) n'))[0].n,2);
await status(cancelled,'cancelled');
assert.equal((await worker('select count(*)::int n from public.mobile_push_claim(20)'))[0]?.n,0); // query returns one row with count=0
assert.equal((await db.query("select count(*)::int n from mobile_push_outbox where state='skipped'")).rows[0].n,2);
console.log('PASS cancelación descarta mensajes pendientes');

// Los cambios de consentimiento se verifican nuevamente antes del envío.
const optOut=await save({audience_user_ids:[manager,other]});
await status(optOut,'published');
assert.equal((await worker('select public.announcement_push_due(100) n'))[0].n,2);
await db.query("update mobile_devices set push_categories=array['study'] where user_id=$1",[manager]);
const claimed=await worker('select category from public.mobile_push_claim(20)');
assert.equal(claimed.length,1,'el usuario opt-out no recibe push');
assert.equal(claimed[0].category,'operations');
console.log('PASS cambio de consentimiento descarta envío');

await db.close();
