import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluateCustomerPulse} from '../lib/crm-customer-pulse.ts';

const file=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sample=(patch={})=>({
 period_start:'2026-10-01',responses:3,minimum_responses:3,threshold_met:true,
 csat_average:4.33,nps_score:33,...patch,
});

test('CSAT/NPS remain hidden until at least three customers respond',()=>{
 for(const n of [0,1,2]){
  const x=evaluateCustomerPulse(sample({responses:n,threshold_met:false,csat_average:null,nps_score:null}));
  assert.equal(x.status,'insufficient');assert.equal(x.csatAverage,null);
  assert.equal(x.npsScore,null);
 }
});
test('valid authentic aggregate stays descriptive and limited to responders',()=>{
 const x=evaluateCustomerPulse(sample());
 assert.equal(x.status,'reportable');assert.equal(x.csatAverage,4.33);
 assert.equal(x.npsScore,33);assert.equal(x.partial,true);
});
test('invalid or fabricated scores fail closed rather than appear healthy',()=>{
 assert.equal(evaluateCustomerPulse(null).status,'unavailable');
 assert.equal(evaluateCustomerPulse(sample({responses:3,threshold_met:true,csat_average:null})).status,'unavailable');
 assert.equal(evaluateCustomerPulse(sample({responses:3,threshold_met:true,nps_score:150})).status,'unavailable');
 assert.equal(evaluateCustomerPulse(sample({responses:3,threshold_met:false})).status,'insufficient');
});
test('database requires active authenticated members, consent version, one quarterly response, private RLS and suppression',()=>{
 const sql=file('supabase/migrations/20261110174000_harkat_customer360_quarterly_pulse.sql');
 for(const token of [
  'enable row level security','from public,anon,authenticated',
  'organization_id,user_id,period_start',
  'm.user_id=p_user and m.active=true',
  'customer_pulse_one_per_quarter',
  'privacy_notice_version',
  'p_notice_version is distinct from',
  'CUSTOMER_PULSE_ALREADY_SUBMITTED',
  'grant execute on function public.crm_submit_customer_pulse',
  'grant execute on function public.crm_withdraw_customer_pulse',
  'grant execute on function public.crm_customer_pulse_summary',
  'case when s.responses>=3',
 ])assert.ok(sql.includes(token),token);
 assert.doesNotMatch(sql,/insert into public\.crm_activities|insert into public\.retention_alerts/);
});
test('feedback form verifies membership, origin, rate limit and consent with optional withdrawal',()=>{
 const route=file('app/api/customer-feedback/route.ts');
 const page=file('app/customer-feedback/[organizationId]/page.tsx');
 for(const token of [
  'isTrustedBrowserRequest(req)','getServerUser()','await supportSession()',
  'consumeRateLimit(','await companyContext(org)',
  'ctx.user.id', // on page, not necessarily api
  "val('consent')!=='yes'",'!rawCsat||!rawNps',
  'crm_submit_customer_pulse','crm_withdraw_customer_pulse',
 ])assert.ok(route.includes(token)||page.includes(token),token);
 for(const token of [
  'ctx.company.name','name="csat"','name="nps"','name="consent"',
  'Retirar mi respuesta de este trimestre',
  'No se comparten calificaciones individuales',
 ])assert.ok(page.includes(token),token);
});
test('owner-only Customer 360 shows only aggregate RPC and no individual responses',()=>{
 const page=file('app/admin/direccion/clientes/[accountId]/page.tsx');
 for(const token of [
  "role!=='owner'","crm_customer_pulse_summary","id=\"satisfaccion\"",
  "evaluateCustomerPulse(pulse)","/customer-feedback/",
  "crm-owner-ui","crm-kpis",
 ])assert.ok(page.includes(token),token);
 assert.ok(!page.includes("from('crm_customer_pulse_responses')"));
});
