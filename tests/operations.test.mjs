import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import {readSpreadsheet,readCsv,SpreadsheetError,SPREADSHEET_LIMITS} from '../lib/spreadsheet-reader.ts';
import {previewTeamImport,importReady,IMPORT_TEMPLATE_CSV,IMPORT_MAX_ROWS} from '../lib/team-import.ts';
import {crmCanMove,crmPipeline,parseCrmAccount,CRM_STAGES} from '../lib/crm.ts';
import {seatStatus,canOffboard} from '../lib/seat-lifecycle.ts';
import {retentionAlerts} from '../lib/retention-alerts.ts';
import {personPlan,postPlanReport,evaluationCsv} from '../lib/evaluation-report.ts';
import {betaReadiness,parseBetaFeedback,CLOSED_BETA} from '../lib/closed-beta.ts';
import {canonicalRedirect,domainStatus,validHostname} from '../lib/custom-domain.ts';
import {PROPOSED_MODULES,PROPOSED_COMPANY_ADDONS,OWNER_DECISIONS} from '../lib/proposed-catalog.ts';
import {DATA_LIFECYCLE} from '../lib/data-lifecycle.ts';
import {operationsEnabled,closedBetaEnabled} from '../lib/operations-feature.ts';

const ctx={memberEmails:['jefa@empresa.com'],pendingEmails:['pendiente@empresa.com'],teams:['Soporte'],managerEmails:['jefa@empresa.com'],available:3};
const DAY=86400000;

test('operations stay off unless explicitly enabled',()=>{
 assert.equal(operationsEnabled({}),false);assert.equal(operationsEnabled({GARCILOGA_OPERATIONS_ENABLED:'true'}),false);assert.equal(operationsEnabled({GARCILOGA_OPERATIONS_ENABLED:'1'}),true);
 assert.equal(closedBetaEnabled({}),false);
});
test('xlsx reader reads shared, rich, inline and numeric cells from the first sheet',()=>{
 const rows=readSpreadsheet(readFileSync(new URL('./fixtures/team-import.xlsx',import.meta.url)));
 assert.deepEqual(rows,[['Correo','Nombre','Rol','','Puesto'],['ana@empresa.com','Ana L&ópez','Colaborador','42','Analista']]);
});
test('csv reader detects semicolons, quotes and BOM; content sniffing ignores the file name',()=>{
 assert.deepEqual(readCsv('﻿correo;nombre\r\n"a@b.com";"Pérez; ""Ana"""\r\n'),[['correo','nombre'],['a@b.com','Pérez; "Ana"']]);
 assert.deepEqual(readCsv('email,role\nx@y.com,learner'),[['email','role'],['x@y.com','learner']]);
 assert.deepEqual(readSpreadsheet(Buffer.from(IMPORT_TEMPLATE_CSV))[0],['correo','nombre','rol','puesto','equipo','reporta a','numero de empleado','sucursal','departamento','fecha de ingreso']);
});
test('spreadsheet reader refuses oversized, encrypted, bomb-like and malformed files',()=>{
 assert.throws(()=>readSpreadsheet(Buffer.alloc(SPREADSHEET_LIMITS.fileBytes+1,'a')),SpreadsheetError);
 assert.throws(()=>readSpreadsheet(Buffer.from('PK\u0003\u0004 not really a zip')),SpreadsheetError);
 // Central directory claiming a 100 MB entry is refused before inflation.
 const data=deflateRawSync(Buffer.alloc(1024));const name=Buffer.from('xl/workbook.xml');
 const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(8,8);local.writeUInt32LE(data.length,18);local.writeUInt32LE(100*1024*1024,22);local.writeUInt16LE(name.length,26);
 const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(8,10);central.writeUInt32LE(data.length,20);central.writeUInt32LE(100*1024*1024,24);central.writeUInt16LE(name.length,28);
 const cdStart=30+name.length+data.length;const eocd=Buffer.alloc(22);eocd.writeUInt32LE(0x06054b50,0);eocd.writeUInt16LE(1,8);eocd.writeUInt16LE(1,10);eocd.writeUInt32LE(46+name.length,12);eocd.writeUInt32LE(cdStart,16);
 assert.throws(()=>readSpreadsheet(Buffer.concat([local,name,data,central,name,eocd])),/TOO_LARGE/);
 const encrypted=Buffer.concat([local,name,data,Buffer.from(central).fill(0,0,0),name,eocd]);encrypted.writeUInt16LE(1,cdStart+8);
 assert.throws(()=>readSpreadsheet(encrypted),/ENCRYPTED/);
});
test('import preview maps Spanish headers and roles, skips existing people and reports issues by row',()=>{
 const p=previewTeamImport([
  ['Correo electrónico','Nombre','Rol','Puesto','Equipo','Reporta a'],
  ['Ana@Empresa.com','Ana','Colaboradora','Analista','soporte','jefa@empresa.com'],
  ['ana@empresa.com','Ana bis','colaborador','','',''],
  ['jefa@empresa.com','Jefa','supervisor','','',''],
  ['pendiente@empresa.com','P','','','',''],
  ['malo@','X','','','',''],
  ['luis@empresa.com','=HYPERLINK("x")','director','','Ventas','nadie@empresa.com'],
 ],ctx);
 assert.deepEqual(p.rows.map(r=>[r.row,r.email,r.role,r.team,r.reports_to_email]),[[2,'ana@empresa.com','learner','Soporte','jefa@empresa.com']]);
 assert.deepEqual(p.skipped.map(s=>s.reason),['duplicate_in_file','already_member','already_invited']);
 assert.deepEqual(p.issues.map(i=>`${i.row}:${i.code}`),['6:INVALID_EMAIL','7:INVALID_ROLE','7:INVALID_NAME','7:UNKNOWN_TEAM','7:UNKNOWN_MANAGER']);
 assert.equal(importReady(p),false);
});
test('import requires an email column, bounded rows and enough seats',()=>{
 assert.equal(previewTeamImport([['nombre'],['Ana']],ctx).issues[0].code,'MISSING_EMAIL_COLUMN');
 assert.equal(previewTeamImport([['correo'],...Array.from({length:IMPORT_MAX_ROWS+1},(_,i)=>[`p${i}@e.com`])],ctx).issues[0].code,'TOO_MANY_ROWS');
 const p=previewTeamImport([['correo'],...['a','b','c','d'].map(x=>[x+'@e.com'])],ctx);
 assert.deepEqual(p.capacity,{available:3,required:4,ok:false});assert.equal(importReady(p),false);
 assert.equal(importReady(previewTeamImport([['correo'],['a@e.com']],ctx)),true);
});
test('CRM pipeline only advances through allowed stages and closed deals do not reopen',()=>{
 assert.equal(crmCanMove('lead','contacted'),true);assert.equal(crmCanMove('lead','won'),false);
 assert.equal(crmCanMove('proposal','won'),true);assert.equal(crmCanMove('won','lost'),false);assert.equal(crmCanMove('lost','lead'),true);
 for(const s of CRM_STAGES)assert.equal(crmCanMove(s,s),false);
});
test('CRM forecast is weighted, counts overdue next steps and computes win rate on closed deals only',()=>{
 const now=new Date('2026-10-21T12:00:00Z'),d=(stage,cents,extra={})=>({id:stage+cents,name:'X',stage,expected_seats:null,expected_mxn_cents:cents,next_step_at:null,updated_at:'2026-10-01',closed_at:null,...extra});
 const s=crmPipeline([d('proposal',100000,{next_step_at:'2026-10-20'}),d('lead',100000),d('won',50000,{closed_at:'2026-10-05'}),d('won',70000,{closed_at:'2026-09-30'}),d('lost',0,{closed_at:'2026-10-02'})],now);
 assert.equal(s.weightedCents,65000);assert.equal(s.overdue,1);assert.equal(s.wonThisMonthCents,50000);assert.equal(s.winRate,2/3);
 assert.equal(crmPipeline([]).winRate,null);
});
test('CRM form parsing validates contacts and money without floating point drift',()=>{
 const base={name:'ACME',source:'web',contact_name:'Ana',contact_email:'ANA@acme.mx',contact_phone:'+52 (55) 1234-5678',expected_seats:'25',expected_mxn:'6,225.10',next_step:'Demo',next_step_at:'2026-10-25'};
 const p=parseCrmAccount(base);assert.equal(p.contact_email,'ana@acme.mx');assert.equal(p.contact_phone,'+525512345678');assert.equal(p.expected_mxn_cents,622510);assert.equal(p.expected_seats,25);
 for(const bad of [{name:'A'},{source:'tv'},{contact_email:'no'},{expected_seats:'0'},{expected_mxn:'-5'},{next_step_at:'mañana'}])assert.equal(parseCrmAccount({...base,...bad}),null);
});
test('seat status never offers capacity on expired or inactive contracts',()=>{
 const now=Date.parse('2026-10-21');
 assert.deepEqual(seatStatus({seatLimit:10,used:4,active:true,validUntil:'2026-11-20'},now).available,6);
 assert.equal(seatStatus({seatLimit:10,used:4,active:false,validUntil:'2026-11-20'},now).available,0);
 assert.equal(seatStatus({seatLimit:10,used:4,active:true,validUntil:'2026-10-01'},now).available,0);
 assert.equal(seatStatus({seatLimit:5,used:6,active:true,validUntil:'2026-11-20'},now).overLimit,true);
});
test('offboarding pre-check mirrors the database rules',()=>{
 const owner={user_id:'o',role:'owner'},t={user_id:'t',role:'learner',active:true};
 assert.deepEqual(canOffboard(owner,t,null),{ok:true});
 assert.equal(canOffboard(owner,{...t,user_id:'o'},null).code,'SELF');
 assert.equal(canOffboard(owner,{...t,role:'owner'},null).code,'OWNER');
 assert.equal(canOffboard({user_id:'m',role:'manager'},t,null).code,'OWNER');
 assert.equal(canOffboard(owner,{...t,active:false},null).code,'INACTIVE');
 assert.equal(canOffboard(owner,t,{user_id:'s',role:'learner',active:true}).code,'SUCCESSOR_INVALID');
});
test('retention alerts cover renewal, expiry, idle seats, inactive teams, paid learners and stalled deals',()=>{
 const now=Date.parse('2026-10-21T12:00:00Z'),ago=n=>new Date(now-n*DAY).toISOString();
 const alerts=retentionAlerts({
  orgs:[{organization_id:'o1',name:'A',seat_limit:10,used:3,active:true,valid_until:new Date(now+5*DAY).toISOString(),members:[{user_id:'a',last_seen:ago(1)},{user_id:'b',last_seen:ago(20)},{user_id:'c',last_seen:null}]},
   {organization_id:'o2',name:'B',seat_limit:5,used:5,active:true,valid_until:ago(1),members:[]},
   {organization_id:'o3',name:'C',seat_limit:5,used:1,active:false,valid_until:ago(1),members:[]}],
  learners:[{user_id:'u1',plan_name:'pro',last_seen:ago(40),created_at:ago(90)},{user_id:'u2',plan_name:'free',last_seen:null,created_at:ago(90)},{user_id:'u3',plan_name:'starter',last_seen:null,created_at:ago(3)}],
  deals:[{id:'d1',stage:'proposal',next_step_at:ago(2),updated_at:ago(2)},{id:'d2',stage:'lead',next_step_at:null,updated_at:ago(10)},{id:'d3',stage:'won',next_step_at:ago(30),updated_at:ago(30)},{id:'d4',stage:'demo',next_step_at:new Date(now+DAY).toISOString(),updated_at:ago(1)}],
 },now);
 assert.deepEqual(alerts.map(a=>`${a.kind}:${a.organization_id??a.user_id??a.crm_account_id}:${a.severity}`),['renewal_due:o1:critical','low_seat_usage:o1:warning','team_inactive:o1:warning','contract_expired:o2:critical','learner_inactive:u1:critical','deal_stalled:d1:info','deal_stalled:d2:info']);
 assert.equal(new Set(alerts.map(a=>a.dedupe_key)).size,alerts.length);
 assert.ok(alerts.every(a=>[a.organization_id,a.user_id,a.crm_account_id].filter(Boolean).length===1));
});
test('7/30/90 plan uses only evidence recorded before each checkpoint and never invents scores',()=>{
 const start=Date.parse('2026-06-01T00:00:00Z'),at=n=>new Date(start+n*DAY).toISOString(),now=start+100*DAY;
 const m={user_id:'a',display_name:'Ana'};
 const assignments=[{user_id:'a',activity_key:'lesson:1',competency:'APIs',created_at:at(0)},{user_id:'a',activity_key:'exam:1',competency:'APIs',created_at:at(0)},{user_id:'a',activity_key:'project:1',competency:'Datos',created_at:at(40)}];
 const evidence=[{user_id:'a',activity_key:'lesson:1',completed:true,score:null,observed_at:at(3)},{user_id:'a',activity_key:'exam:1',completed:true,score:80,observed_at:at(20)},{user_id:'a',activity_key:'project:1',completed:true,score:90,observed_at:at(60)}];
 const p=personPlan(m,assignments,evidence,[],now);
 assert.deepEqual(p.checkpoints.map(c=>c.status),['met','met','met']);
 assert.equal(p.checkpoints[0].completion,0.5);assert.equal(p.checkpoints[0].score,null);assert.equal(p.score,85);assert.equal(p.finished,true);
 const early=personPlan(m,assignments,evidence,[],start+10*DAY);assert.deepEqual(early.checkpoints.map(c=>c.status),['met','pending','pending']);
 const failing=personPlan(m,assignments,[{...evidence[1],score:40}],[{user_id:'a',activity_key:'project:1'}],now);
 assert.deepEqual(failing.checkpoints.map(c=>c.status),['not_met','not_met','not_met']);assert.equal(failing.openErrors,1);
 assert.equal(personPlan({user_id:'z',display_name:'Z'},assignments,evidence,[],now).checkpoints[0].status,'no_data');
});
test('post-plan report aggregates finished people only and recommends next steps',()=>{
 const start=Date.parse('2026-06-01T00:00:00Z'),at=n=>new Date(start+n*DAY).toISOString(),now=start+100*DAY;
 const a=[{user_id:'a',activity_key:'exam:1',competency:'APIs',created_at:at(0)},{user_id:'b',activity_key:'exam:1',competency:'APIs',created_at:at(0)},{user_id:'c',activity_key:'exam:1',competency:'APIs',created_at:at(95)}];
 const e=[{user_id:'a',activity_key:'exam:1',completed:true,score:90,observed_at:at(5)},{user_id:'b',activity_key:'exam:1',completed:true,score:50,observed_at:at(50)}];
 const plans=['a','b','c'].map(u=>personPlan({user_id:u,display_name:u.toUpperCase()},a,e,[],now));
 const r=postPlanReport(plans);
 assert.equal(r.finished,2);assert.equal(r.inProgress,1);assert.deepEqual(r.rates,{start:50,pace:50,mastery:50});assert.equal(r.score,70);
 assert.ok(r.recommendations.some(x=>x.includes('arranque')));
 const csv=evaluationCsv([{...plans[0],display_name:'=cmd|calc'}]);
 assert.ok(csv.startsWith('﻿Persona;'));assert.ok(csv.includes("'=cmd|calc"));
});
test('closed beta readiness counts only consented active learners against the 2 Nov target',()=>{
 const p=(status,consent=true)=>({status,consent_at:consent?'2026-10-20':null});
 const before=Date.parse('2026-10-21T12:00:00Z');
 assert.equal(betaReadiness([...Array(10)].map(()=>p('active')),before).status,'ready');
 assert.equal(betaReadiness([...Array(10)].map(()=>p('invited',false)),before).status,'awaiting_consent');
 const r=betaReadiness([p('active'),p('withdrawn'),p('invited',false)],before);
 assert.deepEqual([r.active,r.reserved,r.free,r.missing,r.status],[1,2,18,9,'recruiting']);
 assert.equal(r.daysLeft,13);assert.equal(betaReadiness([],Date.parse('2026-11-04')).status,'missed');
 assert.equal(CLOSED_BETA.max,20);assert.equal(CLOSED_BETA.min,10);
 assert.deepEqual(parseBetaFeedback('4',' Muy bien ','practice'),{rating:4,message:'Muy bien',area:'practice'});
 for(const bad of [['0','ok ok','practice'],['3','x','practice'],['3','ok ok','otra']])assert.equal(parseBetaFeedback(...bad),null);
});
test('canonical host redirect is production-only, GET-only and never touches webhooks',()=>{
 const env={GARCILOGA_CANONICAL_HOST:'garciloga.com',VERCEL_ENV:'production'};
 const req=(o={})=>({method:'GET',host:'codezero.vercel.app',pathname:'/learn',search:'?a=1',...o});
 assert.equal(canonicalRedirect(env,req()),'https://garciloga.com/learn?a=1');
 assert.equal(canonicalRedirect(env,req({method:'POST'})),null);
 assert.equal(canonicalRedirect(env,req({pathname:'/api/stripe/webhook'})),null);
 assert.equal(canonicalRedirect(env,req({host:'garciloga.com'})),null);
 assert.equal(canonicalRedirect(env,req({host:'evil.example'})),null);
 assert.equal(canonicalRedirect({...env,VERCEL_ENV:'preview'},req()),null);
 assert.equal(canonicalRedirect({...env,GARCILOGA_CANONICAL_HOST:'bad host'},req()),null);
 assert.equal(validHostname('app.garciloga.com'),true);assert.equal(validHostname('10.0.0.1'),false);assert.equal(validHostname('-a.com'),false);
});
test('domain status reports what is missing before the cut-over',()=>{
 const pending=domainStatus({NEXT_PUBLIC_APP_URL:'https://codezero.vercel.app'});
 assert.equal(pending.ready,false);assert.equal(pending.checks.find(c=>c.key==='own_domain').ok,false);
 const ready=domainStatus({NEXT_PUBLIC_APP_URL:'https://garciloga.com/',GARCILOGA_CANONICAL_HOST:'garciloga.com',STRIPE_WEBHOOK_SECRET:'set',CODEZERO_INVITATION_FROM:'Garciloga <hola@mail.garciloga.com>'});
 assert.equal(ready.ready,true);assert.equal(ready.webhookUrl,'https://garciloga.com/api/stripe/webhook');
});
test('proposed catalog is complete and owner decisions stay listed, not implemented',()=>{
 assert.equal(PROPOSED_MODULES.length,14);assert.equal(PROPOSED_COMPANY_ADDONS.length,3);
 assert.deepEqual(OWNER_DECISIONS.map(d=>d.key),['terms_privacy','taxes','RET-03','REV-04']);
 const sql=readFileSync(new URL('../supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql',import.meta.url),'utf8');
 for(const rule of DATA_LIFECYCLE)assert.ok(sql.includes(`delete from public.${rule.table}`)&&sql.includes(`'${rule.days} days'`),rule.table);
});
