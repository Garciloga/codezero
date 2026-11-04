import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const page=read('app/admin/crm/circuito/page.tsx');
const css=read('app/admin/crm/circuito/circuito.css');
const harkat=read('app/admin/crm/page.tsx');

test('commercial circuit is strictly owner-only and cannot grant support session access',()=>{
 assert.match(page,/const staff=await operationsStaff\(\)/);
 assert.match(page,/staff\.profile\.role!=='owner'/);
 assert.match(page,/await supportSession\(\)/);
 assert.match(page,/if\(!staff\|\|staff\.profile\.role!=='owner'\|\|await supportSession\(\)\)notFound\(\)/);
 assert.match(harkat,/\{isOwner&&<Link prefetch=\{false\} href="\/admin\/crm\/circuito">Circuito comercial<\/Link>\}/);
 assert.match(page,/robots:\{index:false,follow:false\}/);
});

test('Harkat reads from actual Stripe, contracts, Talent and email records',()=>{
 for(const table of ['crm_accounts','talent_employer_requests',
   'talent_employer_service_agreements','talent_employer_fee_milestones',
   'talent_employer_service_invoices','talent_finance_subscriptions',
   'notification_outbox','organization_contracts']){
  assert.ok(page.includes("db.from('"+table+"')"),'No real source for '+table);
 }
 assert.match(page,/eq\('mode','live'\)/);
 assert.match(page,/eq\('status','proposed'\)/);
 assert.match(page,/eq\('status','accepted'\)/);
 assert.match(page,/in\('state',\['bounced','complained','failed','dead'\]\)/);
 assert.match(page,/return result\.error\?null:result\.count/);
 assert.doesNotMatch(page,/\.insert\(|\.update\(|\.upsert\(|\.delete\(|\.rpc\(|\.create\(|fetch\(/);
});

test('commercial circuit distinguishes estimates from confirmed payment and CFDI',()=>{
 for(const wording of ['nunca contar cotizaciones','pendientes de atención',
   'sin sustituir la verificación','no equivalen a contratos firmados',
   'Stripe Tax','timbrado']){
  assert.ok(page.toLowerCase().includes(wording.toLowerCase()),'Missing '+wording);
 }
 assert.match(page,/No emite cobros, facturas, correos ni firma acuerdos/);
 assert.doesNotMatch(page,/whsec_[A-Za-z0-9]{10,}|sk_live_[A-Za-z0-9]{10,}|re_[A-Za-z0-9]{10,}/);
});

test('commercial circuit follows appearance and mobile responsive behavior',()=>{
 for(const token of ['--vivo-text','--vivo-muted','--vivo-surface','--vivo-border',
   '--vivo-primary','--vivo-soft','--vivo-focus']){
  assert.ok(css.includes('var('+token),'Missing '+token);
 }
 assert.match(css,/@media\(max-width:720px\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
 assert.match(css,/-webkit-text-fill-color:var\(--vivo-text\)!important/);
 assert.doesNotMatch(css,/prefers-color-scheme:\s*dark/);
});
