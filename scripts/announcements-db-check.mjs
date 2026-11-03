// Centro Global de Comunicados: publicación, visibilidad, expiración, permisos, RLS y aislamiento entre empresas.
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const db=new PGlite();
const U=()=>randomUUID();
const owner=U(),staff=U(),staffAuth=U(),orgAdminA=U(),learnerA=U(),managerA=U(),learnerB=U(),orgAdminB=U(),outsider=U();
const orgA=U(),orgB=U(),teamA=U(),teamB=U();
await db.exec(`create role anon;create role authenticated;grant usage on schema public to anon,authenticated;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create schema codezero_private;
create table public.profiles(id uuid primary key,role text,status text,deleted_at timestamptz);
create table public.organizations(id uuid primary key,name text,active boolean not null default true);
create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid,role text,active boolean not null default true,primary key(organization_id,user_id));
create table public.organization_teams(id uuid primary key,organization_id uuid not null);
create table public.organization_team_members(organization_id uuid,team_id uuid,user_id uuid,primary key(organization_id,team_id,user_id));`);
for(const [id,role] of [[owner,'owner'],[staff,'admin'],[staffAuth,'admin'],[orgAdminA,'learner'],[learnerA,'learner'],[managerA,'learner'],[learnerB,'learner'],[orgAdminB,'learner'],[outsider,'learner']])
 await db.query(`insert into profiles values($1,$2,'active',null)`,[id,role]);
await db.query(`insert into organizations(id,name) values($1,'A'),($2,'B')`,[orgA,orgB]);
await db.query(`insert into organization_memberships values($1,$2,'admin',true),($1,$3,'learner',true),($1,$4,'manager',true),($5,$6,'learner',true),($5,$7,'admin',true)`,[orgA,orgAdminA,learnerA,managerA,orgB,learnerB,orgAdminB]);
await db.query(`insert into organization_teams values($1,$2),($3,$4)`,[teamA,orgA,teamB,orgB]);
await db.query(`insert into organization_team_members values($1,$2,$3)`,[orgA,teamA,learnerA]);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261106090000_global_announcements.sql',import.meta.url),'utf8'));
await db.exec(`grant select on all tables in schema public to authenticated;`); // emulate Supabase default grants; RLS must still restrict
await db.exec(`revoke all on public.platform_announcement_authorizations,public.platform_announcements,public.platform_announcement_dismissals,public.platform_announcement_audit from authenticated;grant select on public.platform_announcement_authorizations,public.platform_announcements,public.platform_announcement_dismissals,public.platform_announcement_audit to authenticated;`);
async function as(uid,sql,args=[]){
 await db.exec('begin');
 try{await db.query(`select set_config('request.jwt.uid',$1,true)`,[uid??'']);await db.exec('set local role authenticated');const r=await db.query(sql,args);await db.exec('commit');return r.rows;}
 catch(e){await db.exec('rollback');throw e;}
}
const save=(uid,payload,id=null,version=null)=>as(uid,`select announcement_save($1,$2::jsonb,$3) id`,[id,JSON.stringify(payload),version]).then(r=>r[0].id);
const status=(uid,id,s)=>as(uid,`select announcement_set_status($1,$2) s`,[id,s]);
const mine=uid=>as(uid,`select id,title from announcements_for_me()`).then(r=>r.map(x=>x.title).sort());
const base={kind:'maintenance',title:'Mantenimiento programado',body:'La plataforma estará en mantenimiento.',priority:'warning'};

// Permisos para anuncios globales.
await assert.rejects(()=>save(staff,base),/FORBIDDEN/);
await assert.rejects(()=>save(orgAdminA,base),/FORBIDDEN/);
await assert.rejects(()=>save(learnerA,base),/FORBIDDEN/);
await assert.rejects(()=>save(null,base),/AUTH_REQUIRED/);
const g=await save(owner,{...base,title:'Global'});
console.log('PASS global announcements: owner only by default (admins and company admins rejected)');
await assert.rejects(()=>as(staff,`select announcement_authorize($1,true)`,[staffAuth]),/FORBIDDEN/);
await assert.rejects(()=>as(owner,`select announcement_authorize($1,true)`,[learnerA]),/ADMIN_REQUIRED/);
await as(owner,`select announcement_authorize($1,true)`,[staffAuth]);
const g2=await save(staffAuth,{...base,kind:'feature',title:'Novedad global',priority:'info'});
await assert.rejects(()=>save(staff,base),/FORBIDDEN/);
console.log('PASS explicit authorization: only owner grants, only to platform admins; other admins unchanged');

// Borrador no visible; publicación visible a todos.
assert.deepEqual(await mine(learnerB),[]);
await status(owner,g,'published');await status(staffAuth,g2,'published');
for(const u of [learnerA,learnerB,outsider,orgAdminB])assert.deepEqual(await mine(u),['Global','Novedad global']);
assert.equal((await as(outsider,`select count(*)::int n from platform_announcements`))[0].n,2);
console.log('PASS publication: drafts hidden, published global visible to every active user');

// Segmentación por empresa, rol, grupo y usuario + aislamiento.
const a1=await save(orgAdminA,{kind:'incident',title:'Empresa A',body:'Incidente en A',priority:'critical',organization_id:orgA,mandatory:true});
const a2=await save(orgAdminA,{kind:'update',title:'Gerentes A',body:'Solo gerentes',organization_id:orgA,audience_roles:['manager']});
const a3=await save(orgAdminA,{kind:'general',title:'Grupo A',body:'Solo equipo',organization_id:orgA,audience_team_ids:[teamA]});
const a4=await save(owner,{kind:'general',title:'Usuario B',body:'Solo una persona',audience_user_ids:[learnerB]});
const a5=await save(owner,{kind:'general',title:'Rol admin',body:'Solo staff',audience_roles:['admin']});
await assert.rejects(()=>save(orgAdminA,{...base,organization_id:orgB}),/FORBIDDEN/);
await assert.rejects(()=>save(orgAdminA,{...base,organization_id:orgA,audience_team_ids:[teamB]}),/TEAM_OUTSIDE_ORGANIZATION/);
await assert.rejects(()=>save(orgAdminA,{...base,organization_id:orgA,audience_user_ids:[learnerB]}),/USER_OUTSIDE_ORGANIZATION/);
await assert.rejects(()=>save(orgAdminA,{...base,organization_id:null},a1),/FORBIDDEN/); // escalar a global
await assert.rejects(()=>status(orgAdminB,a1,'published'),/FORBIDDEN/);
for(const id of [a1,a2,a3,a4,a5])await status(owner,id,'published');
assert.deepEqual(await mine(learnerA),['Empresa A','Global','Grupo A','Novedad global']);
assert.deepEqual(await mine(managerA),['Empresa A','Gerentes A','Global','Novedad global']);
assert.deepEqual(await mine(learnerB),['Global','Novedad global','Usuario B']);
assert.deepEqual(await mine(orgAdminB),['Global','Novedad global']);
assert.deepEqual(await mine(staff),['Global','Novedad global','Rol admin']);
assert.equal((await as(learnerB,`select count(*)::int n from platform_announcements where organization_id=$1`,[orgA]))[0].n,0);
assert.equal((await as(orgAdminB,`select count(*)::int n from platform_announcements where organization_id=$1`,[orgA]))[0].n,0);
assert.equal((await as(orgAdminB,`select count(*)::int n from platform_announcement_audit where organization_id=$1`,[orgA]))[0].n,0);
assert.ok((await as(orgAdminA,`select count(*)::int n from platform_announcement_audit where organization_id=$1`,[orgA]))[0].n>=6);
await assert.rejects(()=>as(orgAdminB,`select announcement_dismiss($1)`,[a1]),/NOT_FOUND/);
console.log('PASS segmentation by company, role, group and user; cross-company reads, writes and audit isolated');

// RLS: sin escritura directa ni consulta de permisos ajenos.
await assert.rejects(()=>as(owner,`insert into platform_announcements(kind,title,body,created_by,updated_by) values('general','xxx','yyy',$1,$1)`,[owner]));
await assert.rejects(()=>as(orgAdminA,`update platform_announcements set title='hack' where id=$1`,[a1]));
await assert.rejects(()=>as(learnerA,`insert into platform_announcement_dismissals values($1,$2)`,[a1,learnerA]));
assert.equal((await as(learnerA,`select can_manage_announcements($1,null) ok`,[owner]))[0].ok,false);
assert.equal((await as(learnerA,`select count(*)::int n from platform_announcement_authorizations`))[0].n,0);
await assert.rejects(()=>as(null,`select * from announcements_for_me()`).then(()=>db.exec('set role anon')).then(()=>db.query('select announcement_dismiss(gen_random_uuid())')));
await db.exec('reset role');
console.log('PASS RLS: no direct writes, no third-party permission probing');

// Cierre: obligatorios no se cierran; no obligatorios se conservan cerrados.
await assert.rejects(()=>as(learnerA,`select announcement_dismiss($1)`,[a1]),/ANNOUNCEMENT_MANDATORY/);
await as(learnerA,`select announcement_dismiss($1)`,[a3]);await as(learnerA,`select announcement_dismiss($1)`,[a3]);
assert.deepEqual(await mine(learnerA),['Empresa A','Global','Novedad global']);
assert.deepEqual(await mine(managerA),['Empresa A','Gerentes A','Global','Novedad global']);
console.log('PASS dismissal persisted per user; mandatory announcements cannot be dismissed');

// Edición con control de versión, desactivación, reactivación, cancelación definitiva.
const v=(await as(owner,`select version from platform_announcements where id=$1`,[g]))[0].version;
await assert.rejects(()=>save(owner,{...base,title:'Global v2'},g,v-1),/VERSION_CONFLICT/);
await save(owner,{...base,title:'Global v2'},g,v);
await status(owner,g,'inactive');assert.ok(!(await mine(learnerB)).includes('Global v2'));
await status(owner,g,'published');assert.ok((await mine(learnerB)).includes('Global v2'));
await assert.rejects(()=>status(owner,g,'draft'),/INVALID_TRANSITION/);
await status(owner,g,'cancelled');assert.ok(!(await mine(learnerB)).includes('Global v2'));
await assert.rejects(()=>status(owner,g,'published'),/ANNOUNCEMENT_CANCELLED/);
await assert.rejects(()=>save(owner,base,g),/ANNOUNCEMENT_CANCELLED/);
const actions=(await as(owner,`select action from platform_announcement_audit where announcement_id=$1 order by id`,[g])).map(r=>r.action);
assert.deepEqual(actions,['created','published','updated','inactivated','reactivated','cancelled']);
console.log('PASS edit with version check, deactivate, reactivate, cancel (terminal) and full audit history');

// Vigencia: futuro oculto, expirado oculto, no se publica expirado.
const fut=await save(owner,{...base,title:'Futuro',starts_at:new Date(Date.now()+3600e3).toISOString()});await status(owner,fut,'published');
assert.ok(!(await mine(learnerB)).includes('Futuro'));
const exp=await save(owner,{...base,title:'Expira',starts_at:new Date(Date.now()-7200e3).toISOString(),expires_at:new Date(Date.now()+3600e3).toISOString()});await status(owner,exp,'published');
assert.ok((await mine(learnerB)).includes('Expira'));
await db.query(`update platform_announcements set starts_at=now()-interval '3 hours',expires_at=now()-interval '1 second' where id=$1`,[exp]);
assert.ok(!(await mine(learnerB)).includes('Expira'));
const old=await save(owner,{...base,title:'Viejo',starts_at:new Date(Date.now()-7200e3).toISOString(),expires_at:new Date(Date.now()-3600e3).toISOString()});
await assert.rejects(()=>status(owner,old,'published'),/ANNOUNCEMENT_EXPIRED/);
await assert.rejects(()=>save(owner,{...base,starts_at:'2026-11-10T00:00:00Z',expires_at:'2026-11-09T00:00:00Z'}));
console.log('PASS schedule: future hidden, expired hidden, expired cannot be published, end before start rejected');

// Revocar autorización global.
await as(owner,`select announcement_authorize($1,false)`,[staffAuth]);
await assert.rejects(()=>save(staffAuth,base),/FORBIDDEN/);
assert.ok(await save(staffAuth,{...base,organization_id:orgA})); // sigue siendo admin de plataforma para empresas
// Membresía inactiva o empresa inactiva pierden visibilidad.
await db.query(`update organization_memberships set active=false where user_id=$1`,[managerA]);
assert.ok(!(await mine(managerA)).includes('Empresa A'));
await db.query(`update organizations set active=false where id=$1`,[orgA]);
await assert.rejects(()=>save(orgAdminA,{...base,organization_id:orgA}),/FORBIDDEN/);
console.log('PASS revocation removes global rights; inactive membership/company loses visibility and management');
console.log('ANNOUNCEMENTS_DB_CHECK OK');
