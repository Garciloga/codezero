import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formToken,handleIntake} from '../lib/talent/commercial/intake.ts';
import {CONSENT_VERSION,leadCapture} from '../lib/talent/commercial/policy.ts';
import {captureArgs,leadDedupeKey,leadEmail,accountHref,contactMethod,productLabel} from '../lib/crm-leads.ts';
import {commercialDb,ACTOR,ADMIN2,LEARNER} from './fixtures/talent-commercial-db.mjs';
const secret='qa-only-'.repeat(8),now=Date.UTC(2026,10,3,10,10);
const env={TALENT_ENABLED:'1',TALENT_COMMERCIAL_PREVIEW:'1',NODE_ENV:'test',TALENT_COMMERCIAL_FORM_SECRET:secret,TALENT_COMMERCIAL_CRM_ACTOR_ID:ACTOR,GARCILOGA_OPERATIONS_ENABLED:'1',TALENT_COMMERCIAL_INTAKE_APPROVED:'1',TALENT_COMMERCIAL_ORIGIN:'http://qa.local'};
const form=(o={})=>new URLSearchParams({company:'Acme QA',name:'Ana Prospecto',email:'ana@acme.example',role:'',intent:'quote',service:'search',locale:'es',consent:'yes',consentVersion:CONSENT_VERSION,token:formToken(secret,now-3000),...o});
const req=body=>new Request('http://qa.local/api/talent/commercial/leads',{method:'POST',headers:{Origin:'http://qa.local','Content-Type':'application/x-www-form-urlencoded'},body});

test('public form → CRM prospect → owner/admin notices; idempotent; private; read state',async()=>{
  const qa=await commercialDb();const q=async(sql,a)=>(await qa.db.query(sql,a)).rows;
  try{
    const deps={env,now:()=>now,consume:qa.consume,save:(lead,key)=>qa.capture(captureArgs(ACTOR,key,leadCapture(lead,new Date(now))))};
    // 1. New request from the public form.
    assert.equal((await handleIntake(req(form()),deps)).status,201);
    const [intake]=await q('select * from crm_lead_intakes');
    assert.equal(intake.company,'Acme QA');assert.equal(intake.contact_name,'Ana Prospecto');assert.equal(intake.contact_email,'ana@acme.example');
    assert.equal(intake.product,'search');assert.equal(intake.channel,'talent_commercial');assert.equal(intake.origin,'/talent?lang=es');assert.equal(intake.account_created,true);
    // 2. One notice per active owner/admin, none for learners; deep link to the request.
    const notices=await q('select user_id,title,href,category from user_inbox_notifications order by user_id');
    assert.deepEqual(notices.map(n=>n.user_id).sort(),[ACTOR,ADMIN2].sort());
    assert.ok(notices.every(n=>n.title==='Nuevo prospecto: Acme QA'&&n.href==='/admin/crm/solicitudes?id='+intake.id&&n.category==='operations'));
    assert.equal(notices.some(n=>n.user_id===LEARNER),false);
    // 3. Technical retry with a fresh token (double click / client retry): folded, no duplicate.
    assert.equal((await handleIntake(req(form({token:formToken(secret,now-2500)})),deps)).status,201);
    assert.equal((await q('select count(*)::int n from crm_lead_intakes'))[0].n,1);
    assert.equal((await q('select count(*)::int n from crm_accounts'))[0].n,1);
    assert.equal((await q('select count(*)::int n from user_inbox_notifications'))[0].n,2);
    assert.equal((await q('select repeat_count from crm_lead_intakes'))[0].repeat_count,1);
    // 4. Same person asks for another product: new request, existing open prospect updated (no second account).
    assert.equal((await handleIntake(req(form({service:'assessment',token:formToken(secret,now-2400)})),deps)).status,201);
    const both=await q('select account_id,account_created from crm_lead_intakes order by created_at');
    assert.equal(both.length,2);assert.equal(both[0].account_id,both[1].account_id);assert.equal(both[1].account_created,false);
    assert.equal((await q('select count(*)::int n from crm_accounts'))[0].n,1);
    assert.equal((await q("select count(*)::int n from crm_activities where kind='inbound'"))[0].n,2);
    assert.equal((await q('select count(*)::int n from user_inbox_notifications'))[0].n,4);
    // 5. Read state: per staff member, synced to the global notification center.
    assert.equal((await q('select crm_lead_mark_read($1,$2) ok',[ACTOR,intake.id]))[0].ok,true);
    assert.equal((await q('select crm_lead_mark_read($1,$2) ok',[ACTOR,intake.id]))[0].ok,true);
    assert.equal((await q('select count(*)::int n from crm_lead_intake_reads'))[0].n,1);
    const inbox=(await q('select id from user_inbox_notifications where user_id=$1 and dedupe_key=$2',[ACTOR,'crm-lead:'+intake.id]))[0];
    assert.equal((await q('select count(*)::int n from notice_read_states where user_id=$1 and event_key=$2',[ACTOR,'inbox:'+inbox.id]))[0].n,1);
    assert.equal((await q('select count(*)::int n from notice_read_states where user_id=$1',[ADMIN2]))[0].n,0);
    // 6. Authorization: non-staff actor cannot capture or read; anon/authenticated have no access.
    await assert.rejects(qa.capture(captureArgs(LEARNER,'talent_commercial:xxxxxxxxxxxx',{channel:'web',origin:null,company:'X',name:'X',email:'x@x.example',phone:null,product:null,detail:{}})),/FORBIDDEN/);
    await assert.rejects(qa.db.query('select crm_lead_mark_read($1,$2)',[LEARNER,intake.id]),/FORBIDDEN/);
    await qa.db.exec('reset role;set role anon');
    await assert.rejects(qa.db.query('select * from crm_lead_intakes'),/permission denied/);
    await assert.rejects(qa.db.query("select * from crm_capture_lead(null,'x','x',null,null,null,null,null,null,null)"),/permission denied/);
    await qa.db.exec('reset role;set role authenticated');
    await assert.rejects(qa.db.query('select * from crm_lead_intake_reads'),/permission denied/);
  }finally{await qa.db.close();}
});
test('spam guards unchanged: honeypot, origin, rate limits never reach the CRM',async()=>{
  let saved=0;const deps={env,now:()=>now,consume:async()=>true,save:async()=>{saved++;}};
  assert.equal((await handleIntake(req(form({website:'http://spam'})),deps)).status,400);
  assert.equal((await handleIntake(new Request('http://qa.local/x',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/x-www-form-urlencoded'},body:form()}),deps)).status,403);
  assert.equal((await handleIntake(req(form({email:'not-an-email'})),deps)).status,422);
  assert.equal((await handleIntake(req(form()),{...deps,consume:async()=>false})).status,429);
  assert.equal(saved,0);
});
test('email body carries the requested fields and no header injection; helpers',()=>{
  const m=leadEmail({id:'11111111-1111-4111-8111-111111111111',company:'Acme\r\nBcc: x@y.z',contact_name:'Ana',contact_email:'ana@acme.example',contact_phone:null,product:'search',channel:'talent_commercial',origin:'/talent?lang=es',created_at:'2026-11-03T16:00:00Z'},'https://app.example/');
  assert.doesNotMatch(m.subject,/[\r\n]/);
  for(const s of ['Nombre: Ana','Empresa: Acme','Contacto: ana@acme.example','Producto de interés: Búsqueda de talento','Fecha:','Origen: Formulario Garciloga Talent','https://app.example/admin/crm/solicitudes?id=1111'])assert.ok(m.text.includes(s),s);
  assert.equal(accountHref('abc'),'/admin/crm?view=cuentas&account=abc#detalle');
  assert.equal(contactMethod({contact_email:'a@b.c',contact_phone:'+5215555555555'}),'Correo · Teléfono');
  assert.equal(productLabel(null),'—');assert.throws(()=>leadDedupeKey('x',''));
});
test('migration keeps prospect data server-only and push payload free of PII',()=>{
  const sql=readFileSync('supabase/migrations/20261107090000_crm_lead_notifications.sql','utf8');
  assert.match(sql,/revoke all on public\.crm_lead_intakes,public\.crm_lead_intake_reads from public,anon,authenticated/);
  assert.match(sql,/notify_in_app\(/);assert.doesNotMatch(sql,/grant[^;]*to (anon|authenticated)/);
  const push=readFileSync('lib/mobile-push.ts','utf8');assert.doesNotMatch(push,/contact_email|company/);
});
