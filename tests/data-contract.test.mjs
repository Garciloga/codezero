import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {loadTs} from './helpers/load-typescript.mjs';
const dc=loadTs('lib/data-contract.ts'),cc=loadTs('lib/command-center.ts');
const snap=JSON.parse(fs.readFileSync('docs/data/production-permissions-20261022.json','utf8'));

test('Growth Suite classifies personal journals and protected history explicitly',()=>{
 for(const table of ['growth_checkins','career_targets','one_on_ones','enterprise_projects','growth_amendments','mentoring_sessions','enterprise_project_events']){
  const c=dc.classify('public.suite_'+table);assert.equal(c.pii,'sensitive');assert.ok(c.owner&&c.retention);
 }
 for(const table of ['mentor_preferences','academy_read_progress','training_campaigns','training_campaign_results'])assert.equal(dc.classify('public.suite_'+table).pii,'personal');
 for(const table of ['enterprise_project_events','training_campaign_results']){
  assert.equal(dc.classify('public.suite_'+table).role,'log');
  assert.ok(dc.permissionFindings({['public.suite_'+table]:{kind:'table',rls:true,policies:1,anon_select:false,auth_select:true,auth_write:true,client_write_scope:'own_rows'}}).some(f=>f.code==='CLIENT_WRITE_ON_PROTECTED'));
 }
 assert.equal(dc.classify('public.suite_unknown_future_table'),null);
});
test('every production relation is classified with owner, data level, role and retention',()=>{for(const name of Object.keys(snap.relations)){const c=dc.classify(name);assert.ok(c,name);assert.ok(c.owner&&c.retention&&c.domain&&c.pii&&c.role,name);}});
test('no critical findings: RLS everywhere, nothing exposed without session, no client writes on protected data',()=>{assert.deepEqual(dc.permissionFindings(snap.relations).filter(f=>f.level==='critical'),[]);});
test('every table in the snapshot has RLS enabled',()=>{for(const [n,p] of Object.entries(snap.relations))if(p.kind==='table')assert.equal(p.rls,true,n);});
test('only public catalogs are visible to anon',()=>{for(const [n,p] of Object.entries(snap.relations))if((p.anon_visible_rows??0)>0)assert.equal(dc.classify(n).role,'catalog',n);});
test('finance, billing logs and audit logs never accept client writes',()=>{for(const [n,p] of Object.entries(snap.relations)){const c=dc.classify(n);if(c.domain==='finance'||c.role==='log'||c.role==='catalog')assert.equal(p.client_write_scope,'denied',n);}});
test('own-row client writes require an explicit grant and stay on personal tables',()=>{for(const [n,p] of Object.entries(snap.relations))if(p.client_write_scope==='own_rows'){assert.ok(p.auth_write,n);assert.notEqual(dc.classify(n).pii,'none',n);}});
test('no anon grant remains on personal data (revoked in Cierre C.5), and the rule still flags one if it reappears',()=>{assert.deepEqual(dc.permissionFindings(snap.relations).filter(f=>f.code==='ANON_GRANT_ON_PII'),[]);
 const back={...snap.relations,'public.support_tickets':{...snap.relations['public.support_tickets'],anon_select:true}};assert.deepEqual(dc.permissionFindings(back).filter(f=>f.code==='ANON_GRANT_ON_PII').map(f=>f.relation),['public.support_tickets']);});
test('new tables are caught: an unknown relation is unclassified and critical',()=>{const f=dc.permissionFindings({'public.unknown_new_table':{kind:'table',rls:true,policies:0,anon_select:false,auth_select:false,auth_write:false,client_write_scope:'denied'}});assert.equal(f[0].code,'UNCLASSIFIED');assert.equal(f[0].level,'critical');});
test('F12 free-text history is sensitive, account-retained and server-write only',()=>{
 for(const name of ['mobile_study_accounts','mobile_study_checkpoints','mobile_study_journal']){
  const entry=dc.classify('public.'+name);assert.ok(entry);assert.equal(entry.domain,'learning');assert.match(entry.retention,/cuenta/);
  if(name!=='mobile_study_accounts')assert.equal(entry.pii,'sensitive');
 }
 assert.equal(dc.classify('public.mobile_study_unknown_future_table'),null);
 const findings=dc.permissionFindings({'public.mobile_study_journal':{kind:'table',rls:true,policies:1,anon_select:false,auth_select:true,auth_write:true,client_write_scope:'own_rows'}});
 assert.ok(findings.some(f=>f.code==='CLIENT_WRITE_ON_PROTECTED'));
});
test('every command-center metric reads only inventoried, classified sources',()=>{for(const m of cc.METRICS)for(const s of m.sources){assert.ok(snap.relations[s],`${m.id} → ${s}`);assert.ok(dc.classify(s),s);}});
test('every migration-created public table is in the snapshot or explicitly newer',()=>{
 const created=new Set();for(const f of fs.readdirSync('supabase/migrations'))for(const m of fs.readFileSync('supabase/migrations/'+f,'utf8').matchAll(/create table (?:if not exists )?public\.([a-z_0-9]+)/gi))created.add('public.'+m[1].toLowerCase());
 const missing=[...created].filter(t=>!snap.relations[t]&&dc.classify(t)===null);assert.deepEqual(missing,[],'Clasifica o elimina: '+missing.join(', '));});

test('F8 notification data is explicitly classified without hiding future tables',()=>{
 const roles={preferences:'truth',templates:'truth',outbox:'queue',events:'log',receipts:'log',daily_quota:'derived',quota_reservations:'derived',suppressions:'truth'};
 for(const [name,role] of Object.entries(roles)){const entry=dc.classify('public.notification_email_'+name);assert.ok(entry,name);assert.equal(entry.pii,'personal');assert.equal(entry.role,role);assert.ok(entry.owner&&entry.retention);}
 assert.equal(dc.classify('public.notification_email_unknown_future_table'),null);
});

test('Prisma candidate journals, provenance and audits are classified without implicitly approving future tables',()=>{
 for(const table of ['detroid_evaluation_journals','detroid_team_assignments','detroid_team_assignment_seats','detroid_editorial_scenarios','detroid_company_library']){
  const c=dc.classify('public.'+table);assert.equal(c.pii,'sensitive');assert.equal(c.role,'truth');assert.ok(c.owner&&c.retention);
 }
 for(const table of ['detroid_evaluation_audit','detroid_team_assignment_audit','detroid_editorial_audit','detroid_company_audit'])assert.equal(dc.classify('public.'+table).role,'log');
 assert.equal(dc.classify('public.detroid_unknown_future_table'),null);
 assert.equal(dc.classify('codezero_private.detroid_attempts').pii,'sensitive');
});
