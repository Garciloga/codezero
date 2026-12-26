import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261104100300_business_bi_six_modules.sql');
const page=read('app/business/intelligence/[organizationId]/[module]/page.tsx');
const actions=read('app/business/intelligence/[organizationId]/actions.ts');
const layout=read('app/business/intelligence/[organizationId]/layout.tsx');
test('six real intelligence surfaces exist with role-checked operational data',()=>{
 for(const mod of ['quality','customer-health','talent-match','process-intelligence','voice','services'])assert.ok(page.includes("'"+mod+"'"),mod);
 assert.match(page,/from\('business_ops_tasks'\)/);
 assert.match(page,/c\.lead/);
});
test('five operational records and voluntary talent interest are persisted with RLS',()=>{
 for(const table of ['business_bi_quality_reviews','business_bi_customer_observations','business_bi_talent_opportunities','business_bi_talent_interests','business_bi_voice_feedback','business_bi_service_requests']){
  assert.ok(sql.includes('create table public.'+table),table);
  assert.ok(sql.includes('alter table public.'+table+' enable row level security'),table);
 }
 assert.match(sql,/grant update\(status\)/);
});
test('no fake scores, hidden transfers or automatic employment decisions',()=>{
 assert.match(page,/no predice satisfacción/i);
 assert.match(page,/sin decisiones laborales automáticas/i);
 assert.match(page,/No se muestran estadísticas simuladas/i);
 assert.match(actions,/expressTalentInterest/);
 assert.doesNotMatch(actions,/createAdminSupabase|service_role|stripe\.checkout/i);
});
test('production BI remains inaccessible until explicitly enabled',()=>{
 assert.match(layout,/VERCEL_ENV==='production'/);
 assert.match(layout,/GARCILOGA_BUSINESS_INTELLIGENCE_ENABLED/);
 assert.match(layout,/notFound\(\)/);
});
