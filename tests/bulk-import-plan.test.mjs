import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {prepareStaffImportPlan,approveStaffImportPlan,stillMatchesApprovedImport}=loadTs('lib/future-modules/bulk-import-plan.ts');
const {previewStaffImport}=loadTs('lib/future-modules/bulk-import.ts');
const rows=()=>[
 {externalEmployeeId:'employee_1',email:'   A@Example.com  ',teamCode:'TEAM_A',positionKey:'customer_success'},
 {externalEmployeeId:'employee_2',email:'b@example.com',teamCode:'TEAM_A',positionKey:'account_manager'},
];
const input=(changes={})=>({batchId:'batch_1',organizationId:'org_1',requestedByUserId:'user_1',
 rows:rows(),preparedAt:'2026-10-28T12:00:00Z',expiresAt:'2026-10-29T12:00:00Z',...changes});
const admin=(changes={})=>({organizationId:'org_1',userId:'admin_1',active:true,role:'admin',...changes});
const command=(plan,changes={})=>({actionId:'action_1',reviewerUserId:'admin_1',
 expectedRevision:1,decision:'approve',confirmedFingerprint:plan.fingerprint,
 decidedAt:'2026-10-28T14:00:00Z',...changes});
const fail=(result,reason)=>{assert.equal(result.ok,false);assert.equal(result.reason,reason)};

test('creates stable, PII-free, write-disabled batch plan from normalized rows',()=>{
 const p=prepareStaffImportPlan(input());assert.equal(p.ok,true);
 assert.equal(p.value.status,'prepared');assert.equal(p.value.revision,1);
 assert.match(p.value.fingerprint,/^[a-f0-9]{64}$/);
 assert.equal(p.value.rowCount,2);assert.equal(p.value.writeEnabled,false);
 assert.equal(p.value.needsDurableAuthorization,true);
 assert.equal('rows' in p.value,false);assert.equal('email' in p.value,false);
 const normal=prepareStaffImportPlan(input({rows:[{...rows()[0],email:'a@example.com'},rows()[1]]}));
 assert.equal(normal.value.fingerprint,p.value.fingerprint);
});
test('invalid, duplicate and CSV formula rows cannot be silently dropped',()=>{
 fail(prepareStaffImportPlan(input({rows:[...rows(),{...rows()[1]}]})),'INVALID_ROWS');
 fail(prepareStaffImportPlan(input({rows:[{...rows()[0],teamCode:'=cmd'},rows()[1]]})),'INVALID_ROWS');
 fail(prepareStaffImportPlan(input({rows:[]})),'INVALID_ROWS');
 fail(prepareStaffImportPlan(input({expiresAt:'2026-10-30T13:00:00Z'})),'INVALID_TIME');
});
test('admins can approve with fingerprint, but approval never grants writes',()=>{
 const plan=prepareStaffImportPlan(input()).value;
 const result=approveStaffImportPlan({current:plan,actor:admin(),command:command(plan)});
 assert.equal(result.ok,true);assert.equal(result.value.status,'approved');
 assert.equal(result.value.revision,2);assert.equal(result.value.writeEnabled,false);
 assert.equal(result.value.needsDurableAuthorization,true);
 const preview=previewStaffImport({organizationId:'org_1',rows:rows()}).value;
 assert.equal(stillMatchesApprovedImport(result.value,preview,'2026-10-28T14:01:00Z'),true);
});
test('wrong tenant, self asserted roles and fingerprint changes are denied',()=>{
 const plan=prepareStaffImportPlan(input()).value;
 fail(approveStaffImportPlan({current:plan,actor:admin({organizationId:'org_2'}),command:command(plan)}),'TENANT_MISMATCH');
 fail(approveStaffImportPlan({current:plan,actor:admin({role:'manager'}),command:command(plan)}),'FORBIDDEN');
 fail(approveStaffImportPlan({current:plan,actor:admin({userId:'stranger'}),command:command(plan)}),'FORBIDDEN');
 fail(approveStaffImportPlan({current:plan,actor:admin(),command:command(plan,{confirmedFingerprint:'f'.repeat(64)})}),'STALE_PREVIEW');
});
test('stale, expired, reordered source and replay conflict are handled',()=>{
 const plan=prepareStaffImportPlan(input()).value;
 fail(approveStaffImportPlan({current:plan,actor:admin(),command:command(plan,{expectedRevision:2})}),'CONFLICT');
 fail(approveStaffImportPlan({current:plan,actor:admin(),command:command(plan,{decidedAt:'2026-10-30T12:00:00Z'})}),'EXPIRED');
 const approved=approveStaffImportPlan({current:plan,actor:admin(),command:command(plan)}).value;
 const replay=approveStaffImportPlan({current:approved,actor:admin(),command:command(plan,{decidedAt:'2026-10-28T15:00:00Z'})});
 assert.equal(replay.ok,true);assert.strictEqual(replay.value,approved);
 fail(approveStaffImportPlan({current:approved,actor:admin(),command:command(plan,{actionId:'action_2',expectedRevision:2})}),'INVALID_TRANSITION');
 const changed=previewStaffImport({organizationId:'org_1',rows:[rows()[1],rows()[0]]}).value;
 assert.equal(stillMatchesApprovedImport(approved,changed,'2026-10-28T14:01:00Z'),false);
 assert.equal(stillMatchesApprovedImport(approved,previewStaffImport({organizationId:'org_2',rows:rows()}).value,'2026-10-28T14:01:00Z'),false);
});
test('rejection is terminal and cannot enable imports',()=>{
 const plan=prepareStaffImportPlan(input()).value;
 const rejected=approveStaffImportPlan({current:plan,actor:admin(),command:command(plan,{decision:'reject'})});
 assert.equal(rejected.ok,true);assert.equal(rejected.value.status,'rejected');
 assert.equal(rejected.value.writeEnabled,false);
});
