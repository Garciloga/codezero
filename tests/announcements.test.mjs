import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {announcementPayload,effectiveStatus,parseInstant,announcementErrorCode,audienceSummary} from '../lib/announcements-policy.mjs';
const form=o=>{const f=new FormData();for(const [k,v] of Object.entries(o))for(const x of [].concat(v))f.append(k,x);return f;};
const ok={kind:'maintenance',priority:'warning',title:'Mantenimiento',body:'Ventana nocturna',starts_at:'2026-11-10T22:00',expires_at:'2026-11-11T02:00'};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('el editor produce un payload global válido con fechas en hora de México',()=>{
 const {payload,error}=announcementPayload(form(ok));assert.equal(error,undefined);
 assert.equal(payload.organization_id,null);assert.equal(payload.starts_at,'2026-11-11T04:00:00.000Z');assert.equal(payload.mandatory,false);
});
test('segmentación por empresa, rol, grupo y usuario',()=>{
 const org='11111111-1111-4111-8111-111111111111',team='22222222-2222-4222-8222-222222222222',u='33333333-3333-4333-8333-333333333333';
 const {payload}=announcementPayload(form({...ok,scope:'organization',organization_id:org,audience_roles:['manager','learner'],audience_team_ids:team,audience_user_ids:u+','+u,mandatory:'on'}));
 assert.deepEqual([payload.organization_id,payload.audience_roles,payload.audience_team_ids,payload.audience_user_ids,payload.mandatory],[org,['manager','learner'],[team],[u],true]);
 assert.match(audienceSummary(payload,'Acme'),/Empresa Acme · Roles: Gerente, Colaborador · 1 grupo/);
});
test('rechaza datos inválidos',()=>{
 for(const [patch,code] of [[{kind:'x'},'INVALID_KIND'],[{priority:'x'},'INVALID_PRIORITY'],[{title:'a'},'INVALID_TITLE'],[{body:''},'INVALID_BODY'],[{scope:'organization',organization_id:'nope'},'INVALID_ORGANIZATION'],[{audience_roles:'root'},'INVALID_ROLE'],[{audience_team_ids:'22222222-2222-4222-8222-222222222222'},'TEAM_REQUIRES_ORGANIZATION'],[{audience_user_ids:'x'},'INVALID_USER'],[{expires_at:'2026-11-09T00:00'},'EXPIRES_BEFORE_START'],[{starts_at:'mañana'},'INVALID_DATE']])
  assert.equal(announcementPayload(form({...ok,...patch})).error,code,code);
});
test('estado efectivo: programado, en vigor, expirado',()=>{
 const now=Date.parse('2026-11-11T00:00:00Z'),a={status:'published',starts_at:'2026-11-10T00:00:00Z',expires_at:'2026-11-12T00:00:00Z'};
 assert.equal(effectiveStatus(a,now),'live');assert.equal(effectiveStatus({...a,starts_at:'2026-11-11T01:00:00Z'},now),'scheduled');
 assert.equal(effectiveStatus({...a,expires_at:'2026-11-10T12:00:00Z'},now),'expired');assert.equal(effectiveStatus({...a,status:'cancelled'},now),'cancelled');
 assert.equal(parseInstant(''),null);assert.equal(announcementErrorCode('ERROR: FORBIDDEN'),'FORBIDDEN');
});
test('las rutas validan permisos en servidor y escriben solo por RPC con la sesión del usuario',()=>{
 const admin=read('app/api/admin/announcements/route.ts'),dismiss=read('app/api/announcements/dismiss/route.ts');
 for(const src of [admin,dismiss]){assert.match(src,/isTrustedBrowserRequest\(req\)/);assert.match(src,/supportSession\(\)/);assert.match(src,/consumeRateLimit/);assert.doesNotMatch(src,/createAdminSupabase/);}
 assert.match(admin,/requireOwner\(user\.id\)/);assert.match(admin,/rpc\('announcement_save'/);assert.match(dismiss,/rpc\('announcement_dismiss'/);
});
test('la migración restringe anuncios globales y aplica RLS sin tocar permisos existentes',()=>{
 const sql=read('supabase/migrations/20261106090000_global_announcements.sql');
 for(const t of ['platform_announcements','platform_announcement_dismissals','platform_announcement_audit'])assert.match(sql,new RegExp(`alter table public\\.${t} enable row level security`));
 assert.match(sql,/p\.deleted_at is null and p\.role='owner'\)/);assert.doesNotMatch(sql,/m\.role in\('owner','admin'\)/);
 assert.doesNotMatch(sql,/update public\.(profiles|organization_memberships)/);assert.doesNotMatch(sql,/alter table public\.(profiles|organization_memberships)/);
 assert.doesNotMatch(sql,/grant (insert|update|delete)/i);
});
test('banners en el layout, sección en Administrar y avisos en la campana',()=>{
 assert.match(read('app/layout.tsx'),/announcements=\{user \? <AnnouncementBanners\/> : null\}/);
 for(const shell of ['app/components/vivo-shell.tsx','app/components/pocket-employee-shell.tsx'])assert.match(read(shell),/\{announcements\}/,shell);
 assert.match(read('app/admin/page.tsx'),/operatorRole==='owner'&&<a className="btn" href="\/admin\/communications">Comunicados</);
 assert.match(read('lib/notifications-server.ts'),/rpc\('announcements_for_me'\)\)/);
 assert.match(read('app/components/announcement-banner-list.tsx'),/!a\.mandatory&&<button/);
});
test('selector de audiencia: opciones y vista previa solo para el propietario, alcance calculado en la base',()=>{
 const opts=read('app/api/admin/announcements/options/route.ts'),prev=read('app/api/admin/announcements/preview/route.ts'),picker=read('app/components/announcement-audience-picker.tsx');
 for(const src of [opts,prev]){assert.match(src,/requireOwner\(user\.id\)/);assert.match(src,/supportSession\(\)/);assert.match(src,/consumeRateLimit/);}
 assert.match(prev,/rpc\('announcement_audience_count'/);assert.match(opts,/\.eq\('organization_id',org\)/);
 assert.match(picker,/name="audience_user_ids"/);assert.match(picker,/Llegará a/);
 assert.match(read('app/admin/communications/page.tsx'),/<AnnouncementAudiencePicker/);
});
