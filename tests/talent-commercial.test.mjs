import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formToken,validFormToken,handleIntake} from '../lib/talent/commercial/intake.ts';
import {parseLead,commercialPreviewEnabled,CONSENT_VERSION,previewSearchPricing,crmLeadArgs,leadCapture,localeOf} from '../lib/talent/commercial/policy.ts';
import {commercialDb,ACTOR} from './fixtures/talent-commercial-db.mjs';
import {captureArgs} from '../lib/crm-leads.ts';
const secret='qa-only-'.repeat(8),now=Date.UTC(2026,10,3,10,10);
const env={TALENT_ENABLED:'1',TALENT_COMMERCIAL_PREVIEW:'1',NODE_ENV:'test',TALENT_COMMERCIAL_FORM_SECRET:secret,TALENT_COMMERCIAL_CRM_ACTOR_ID:ACTOR,GARCILOGA_OPERATIONS_ENABLED:'1',TALENT_COMMERCIAL_INTAKE_APPROVED:'1',TALENT_COMMERCIAL_ORIGIN:'http://qa.local'};
function form(overrides={}){return new URLSearchParams({company:'Empresa QA',name:'Contacto Sintético',email:'qa@example.test',role:'Customer Success',intent:'vacancy',service:'assessment',locale:'es',consent:'yes',consentVersion:CONSENT_VERSION,token:formToken(secret,now-3000),...overrides});}
const req=(body,origin='http://qa.local')=>new Request('http://qa.local/api/talent/commercial/leads',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body});
const noop={env,consume:async()=>true,save:async()=>{},now:()=>now};
test('preview defaults off, production forbidden, explicit core kill switch',()=>{
  assert.equal(commercialPreviewEnabled({}),false);assert.equal(commercialPreviewEnabled(env),true);
  assert.equal(commercialPreviewEnabled({...env,NODE_ENV:'production'}),false);
  assert.equal(commercialPreviewEnabled({...env,VERCEL_ENV:'production'}),false);
  assert.equal(commercialPreviewEnabled({...env,NODE_ENV:'production',VERCEL_ENV:'preview'}),true);
  assert.equal(commercialPreviewEnabled({...env,TALENT_FLAGS_DISABLED:'talent.core'}),false);
});
test('all locales have complete authored content and fallback',()=>{
  const base=JSON.parse(readFileSync('lib/talent/commercial/es.json'));
  for(const l of ['es','en','pt','fr']){const copy=JSON.parse(readFileSync(`lib/talent/commercial/${l}.json`));assert.deepEqual(Object.keys(copy),Object.keys(base));assert.equal(copy.serviceDescriptions.length,7);for(const value of Object.values(copy))assert.ok(Array.isArray(value)||value.length>0);}
  assert.equal(localeOf('xx'),'es');
});
test('signed tokens reject tampering, early submit, expiry and hourly replay',()=>{
  const token=formToken(secret,now-3000);assert.ok(validFormToken(token,secret,now));
  assert.equal(validFormToken(token+'a',secret,now),false);assert.equal(validFormToken(token,'x'.repeat(40),now),false);
  assert.equal(validFormToken(formToken(secret,now),secret,now),false);
  assert.equal(validFormToken(token,secret,now+31*60000),false);
  assert.equal(validFormToken(formToken(secret,Date.UTC(2026,10,3,10,59,50)),secret,Date.UTC(2026,10,3,11,0,1)),false);
});
test('strict input, consent and tenant/actor fields cannot control CRM ownership',()=>{
  const data=new FormData();for(const [k,v]of form({organization_id:'attacker',actor:'attacker',marketing:'no'}))data.set(k,v);
  const lead=parseLead(data);assert.ok(lead);assert.equal(lead.marketing,false);assert.ok(!('organization_id'in lead));
  for(const [key,value]of [['consent','no'],['email','invalid'],['locale','xx'],['service','internal'],['role',''],['name','x'],['company','x\ncorp'],['consentVersion','old']]){const bad=new FormData();for(const [k,v]of data)bad.set(k,v);bad.set(key,value);assert.equal(parseLead(bad),null,key);}
  const args=crmLeadArgs({...lead,role:'"'.repeat(80),service:'employer-brand'},ACTOR,new Date(now));assert.ok(args.p_next_step.length<=300);assert.equal(args.p_actor,ACTOR);assert.equal(JSON.parse(args.p_next_step).r,'"'.repeat(80));
});
test('HTTP rejects bad origins, honeypot, duplicated fields, oversize, unapproved capture',async()=>{
  assert.equal((await handleIntake(req(form(),'https://evil.example'),noop)).status,403);
  assert.equal((await handleIntake(req(form({website:'bot'})),noop)).status,400);
  const duplicate=form();duplicate.append('company','duplicate');assert.equal((await handleIntake(req(duplicate),noop)).status,400);
  assert.equal((await handleIntake(req(form({company:'a'.repeat(9000)})),noop)).status,413);
  assert.equal((await handleIntake(req(form({consent:'no'})),noop)).status,422);
  assert.equal((await handleIntake(req(form()),{...noop,env:{...env,TALENT_COMMERCIAL_INTAKE_APPROVED:'0'}})).status,503);
  assert.equal((await handleIntake(req(form()),{...noop,env:{...env,TALENT_ENABLED:'0'}})).status,404);
});
test('no false success on rate/storage failure; no SQL details in response',async()=>{
  assert.equal((await handleIntake(req(form()),{...noop,consume:async()=>false})).status,429);
  const result=await handleIntake(req(form()),{...noop,save:async()=>{throw Error('sensitive SQL');}});
  assert.equal(result.status,503);assert.ok(!(await result.text()).includes('SQL'));
});
test('configurable proposed pricing validates overrides without live prices',()=>{
  assert.equal(previewSearchPricing()[1].rate,.18);
  const custom=previewSearchPricing().map(t=>({...t,rate:.2}));assert.equal(previewSearchPricing(JSON.stringify(custom))[0].rate,.2);
  assert.throws(()=>previewSearchPricing('[{}]'));assert.throws(()=>previewSearchPricing(JSON.stringify(custom.map(t=>({...t,rate:-1})))));
});
test('actual CSS palette meets AA text contrast across gradient and translucent card bounds',()=>{
  const css=readFileSync('app/components/talent-commercial/site.module.css','utf8');
  const color=name=>css.match(new RegExp(`--${name}:(#[0-9a-f]{6})`))[1];
  const rgb=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
  const luminance=channels=>channels.map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  const gradient=css.match(/radial-gradient\([^#]+(#[0-9a-f]{6})/)[1];
  const backgrounds=[rgb(color('paper')),rgb(gradient),rgb('#ffffff'),rgb(gradient).map(c=>.9+.1*c)];
  for(const token of ['ink','muted','accent'])for(const bg of backgrounds)assert.ok(contrast(rgb(color(token)),bg)>=4.5,token);
  assert.ok(contrast(rgb('#ffffff'),rgb(color('accent')))>=4.5);
  assert.ok(contrast(rgb('#ffffff'),rgb('#526b60'))>=4.5,'disabled button label remains readable');
});
test('HTTP → real disposable CRM SQL: lead, contact, consent, no duplicate parallel submission',async()=>{
  const qa=await commercialDb();
  try{
    const deps={env,now:()=>now,consume:qa.consume,save:(lead,key)=>qa.capture(captureArgs(ACTOR,key,leadCapture(lead,new Date(now))))};
    const body=form(),results=await Promise.all([handleIntake(req(body),deps),handleIntake(req(body),deps)]);
    // A technical retry of the same signed submission is idempotent: both succeed, one prospect.
    assert.deepEqual(results.map(r=>r.status).sort(),[201,201]);
    const {rows}=await qa.db.query('select a.stage,a.source,a.organization_id,a.owner_id,c.email from crm_accounts a join crm_contacts c on c.account_id=a.id');
    assert.equal(rows.length,1);assert.equal(rows[0].stage,'lead');assert.equal(rows[0].source,'web');assert.equal(rows[0].organization_id,null);assert.equal(rows[0].owner_id,ACTOR);assert.equal(rows[0].email,'qa@example.test');
    const intake=(await qa.db.query('select detail,repeat_count from crm_lead_intakes')).rows;assert.equal(intake.length,1);assert.equal(intake[0].detail.consent,CONSENT_VERSION);assert.equal(intake[0].repeat_count,1);
    assert.equal((await qa.db.query("select count(*)::int as n from crm_activities where kind='created'")).rows[0].n,1);
    await qa.db.exec('reset role;set role anon');await assert.rejects(qa.db.query('select * from crm_contacts'),/permission denied/);
  }finally{await qa.db.close();}
});
