import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cashPlanning} from '../lib/finance-planning.ts';
import {finopsSummary} from '../lib/finops.ts';

const read=(s)=>readFileSync(new URL('../'+s,import.meta.url),'utf8');

test('CRM 360 requires owner, rejects support sessions and limits history',()=>{
 const p=read('app/admin/direccion/clientes/[accountId]/page.tsx');
 assert.match(p,/role!=='owner'/);
 assert.match(p,/await supportSession\(\)/);
 assert.match(p,/uuid\.test\(accountId\)/);
 assert.match(p,/crm_contacts/);
 assert.match(p,/crm_activities/);
 assert.match(p,/organization_contracts/);
 assert.match(p,/partial&&/);
 assert.doesNotMatch(p,/\.insert\(|\.update\(|\.delete\(/);
 const crm=read('app/admin/crm/page.tsx');
 assert.match(crm,/isOwner&&<p>/);
 assert.match(crm,/\/admin\/direccion\/clientes/);
});
test('Finance command only reads obligations and FinOps without booking cash',()=>{
 const p=read('app/admin/direccion/finanzas/page.tsx');
 const owner=read('app/admin/direccion/page.tsx');
 assert.match(p,/role!=='owner'/);
 assert.match(p,/await supportSession\(\)/);
 assert.match(p,/financeEnabled\(\)/);
 assert.match(p,/finance_obligations/);
 assert.match(p,/finops_contracts/);
 assert.match(p,/partial/);
 assert.match(p,/sin conexión bancaria/i);
 assert.doesNotMatch(p,/\.insert\(|\.update\(|\.delete\(|stripe\.charges/);
 assert.match(owner,/href="\/admin\/direccion\/finanzas"/);
});
test('financial scenarios do not count proposed contracts as accounts payable or bank cash',()=>{
 const obligations=[{
  id:'1',direction:'payable',counterparty:'Provider',description:'Invoice',
  amount_total:1000,amount_paid:250,due_date:'2026-11-15',state:'open',
 }];
 const p=cashPlanning(obligations,'2026-11-01');
 assert.equal(p.outstandingPayable,750);
 assert.equal(p.projections[0].committedOut,750);
 const c=finopsSummary([{
  id:'a',legal_entity:'Garciloga',provider:'Provider',service:'Demo',
  category:'optional',state:'suggested',currency:'USD',amount_cents:5000,
  cycle:'monthly',next_due:'2026-11-15',fx_mxn:null,
  portal_url:null,approval_reference:null,version:1,
 }],'2026-11-01');
 assert.equal(c.monthlyEquivalentCents,0);
 assert.equal(c.activeCount,0);
 assert.equal(c.suggestedCount,1);
});

test('all relative imports in new owner routes resolve to an actual source file',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 for(const file of [
  'app/admin/direccion/clientes/[accountId]/page.tsx',
  'app/admin/direccion/finanzas/page.tsx',
 ]){
  const source=read(file);
  for(const line of source.split('\n')){
   const match=line.match(/from ['"]([^'"]+)['"]/);
   if(!match||!match[1].startsWith('.'))continue;
   const location=resolve(root,dirname(file),match[1]);
   // '' covers imports written with their full file name, such as CSS modules.
   const extensions=['','.ts','.tsx','.js','.mjs','/index.ts','/index.tsx'];
   assert.ok(extensions.some(ext=>existsSync(location+ext)),file+' cannot resolve '+match[1]);
  }
 }
});
