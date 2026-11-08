import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluateCustomerSupport} from '../lib/crm-customer-support.ts';

const file=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const fixture=(overrides={})=>({
 total:4,open:0,waiting_user:0,resolved:4,urgent_open:0,high_open:0,
 reopened:0,first_response_pending:0,recent:[],...overrides,
});

test('gray when no verified tickets; a quiet system is not a satisfied customer',()=>{
 assert.equal(evaluateCustomerSupport(null).status,'unknown');
 assert.equal(evaluateCustomerSupport(fixture({total:0,resolved:0})).status,'unknown');
});
test('green only when linked support tickets are resolved or closed',()=>{
 const health=evaluateCustomerSupport(fixture());
 assert.equal(health.status,'green');assert.equal(health.partial,true);
});
test('red when urgent or multiple high-priority tickets remain open',()=>{
 assert.equal(evaluateCustomerSupport(fixture({open:1,urgent_open:1,resolved:3})).status,'red');
 assert.equal(evaluateCustomerSupport(fixture({open:2,high_open:2,resolved:2})).status,'red');
});
test('yellow when tickets remain open or have reopened history',()=>{
 assert.equal(evaluateCustomerSupport(fixture({open:1,resolved:3})).status,'yellow');
 assert.equal(evaluateCustomerSupport(fixture({reopened:2})).status,'yellow');
});
test('invalid or inconsistent support counts must not produce green',()=>{
 assert.equal(evaluateCustomerSupport(fixture({open:5})).status,'unknown');
 assert.equal(evaluateCustomerSupport(fixture({urgent_open:1})).status,'unknown');
 assert.equal(evaluateCustomerSupport(fixture({total:-1})).status,'unknown');
 assert.equal(evaluateCustomerSupport(fixture({waiting_user:2,open:1,resolved:3})).status,'unknown');
});
test('support links are owner-created and private; no implicit organization attribution',()=>{
 const sql=file('supabase/migrations/20261110173000_harkat_customer360_support_links.sql');
 const fix=file('supabase/migrations/20261110173100_harkat_customer360_support_recheck.sql');
 const route=file('app/api/admin/direccion/crm/route.ts');
 const page=file('app/admin/direccion/clientes/[accountId]/page.tsx');
 for(const token of [
  'crm_customer_support_links','enable row level security',
  'revoke all on public.crm_customer_support_links from public,anon,authenticated',
  "p.role='owner'","v_memberships<>1",'SENSITIVE_TICKET_RESTRICTED',
  'TICKET_ALREADY_LINKED_TO_OTHER_ACCOUNT',
  'grant execute on function public.crm_customer_support_summary(uuid) to service_role',
 ])assert.ok(sql.includes(token),token);
 for(const token of [
  'pg_advisory_xact_lock','other.organization_id<>a.organization_id',
  "lower(coalesce(t.category,'')) !~",
 ])assert.ok(fix.includes(token),token);
 for(const token of [
  "action==='customer_support_link'","value('confirm_link')!=='yes'",
  'crm_link_customer_support_ticket',"requireAdmin(user.id)","isTrustedBrowserRequest(req)",
 ])assert.ok(route.includes(token),token);
 for(const token of [
  "crm_customer_support_summary","id=\"soporte\"","crm-owner-ui","crm-kpis",
  'No se copian mensajes, adjuntos, nombres ni descripciones',
  'La ausencia de tickets vinculados deja el semáforo gris',
 ])assert.ok(page.includes(token),token);
 assert.ok(!sql.includes('t.description')&&!sql.includes('t.subject')&&!sql.includes('t.original_query'));
 assert.ok(!page.includes('support_ticket_messages'));
});
