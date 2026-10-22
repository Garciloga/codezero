import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

// Static validation of the approved internal role model: no production DB, no real users.
// Dynamic permission and transaction checks remain in tests/staff-postgres-integration.test.mjs.
const load=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=load('lib/internal-access.ts');
const sf=ts.createSourceFile('internal-access.ts',source,ts.ScriptTarget.ES2022,true,ts.ScriptKind.TS);
const variables=sf.statements.filter(ts.isVariableStatement).flatMap(s=>Array.from(s.declarationList.declarations));
const roleDecl=variables.find(d=>d.name.getText(sf)==='INTERNAL_ROLES');
if(!roleDecl)throw new Error('INTERNAL_ROLES_MISSING');
const roleObject=ts.isAsExpression(roleDecl.initializer)?roleDecl.initializer.expression:roleDecl.initializer;
if(!ts.isObjectLiteralExpression(roleObject))throw new Error('INTERNAL_ROLES_NOT_STATIC');
const actual={};
for(const prop of roleObject.properties){
  if(!ts.isPropertyAssignment(prop)||!ts.isObjectLiteralExpression(prop.initializer))throw new Error('INVALID_ROLE');
  const name=prop.name.getText(sf).replace(/^['"]|['"]$/g,'');
  const permissions=prop.initializer.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(sf)==='permissions');
  if(!permissions||!ts.isArrayLiteralExpression(permissions.initializer))throw new Error('ROLE_PERMISSIONS_NOT_STATIC');
  actual[name]=permissions.initializer.elements.map(item=>{
    if(!ts.isStringLiteral(item))throw new Error('PERMISSION_NOT_LITERAL');
    return item.text;
  });
}
test('ten owner-approved administrative categories map to nine scoped staff roles',()=>{
  assert.deepEqual(Object.keys(actual).sort(),[
    'general_admin','finance','support','customer_success','sales',
    'marketing','academic','engineering','security'
  ].sort());
  assert.match(source,/if\(profile\.role==='owner'\)return\s*\{owner:true,staff:true,permissions:new Set<Permission>\(PERMISSIONS\)\}/);
  assert.ok(!actual.general_admin.some(p=>p.startsWith('finance.')),'general admin never inherits tax or finance access');
  for(const role of Object.keys(actual)){
    if(role!=='finance')assert.ok(!actual[role].some(p=>p.startsWith('finance.')),role+' must not receive finance by default');
    if(role!=='general_admin'&&role!=='security')assert.ok(!actual[role].includes('staff.view'),role+' must not browse staff by default');
    assert.ok(!actual[role].some(p=>p.startsWith('customer.')),role+' must not silently access customers');
  }
  assert.deepEqual(actual.finance.slice().sort(),['finance.view','finance.write','finance.export','finance.tax_review'].sort());
  assert.deepEqual(actual.support.slice().sort(),['support.view','support.reply'].sort());
  assert.deepEqual(actual.academic,['academic.view']);
  assert.deepEqual(actual.marketing,['marketing.view']);
  assert.match(source,/if\(grantError\)return\s*\{owner:false,staff:false,permissions:new Set<Permission>\(\)\}/);
  assert.match(source,/if\(overrideError\)\s*return\s*\{owner:false,staff:false,permissions:new Set<Permission>\(\)\}/);
  assert.match(source,/!override\.permission_key\.startsWith\('customer\.'\)/);
});

test('financial view does not present corporate ISR as an applicable personal tax',()=>{
  const ui=load('app/internal/finance/page.tsx');
  assert.doesNotMatch(ui,/s\.estimatedCorporateAnnualIsrOnSimplifiedMargin/);
  assert.doesNotMatch(ui,/t\.mCorporate/);
  assert.match(ui,/t\.taxCaution/);
  assert.match(ui,/if\(!financeEnabled\(\)\)notFound\(\)/);
});
