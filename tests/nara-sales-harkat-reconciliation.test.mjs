import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileApolloToHarkat} from '../lib/nara/sales/harkat-reconciliation.ts';
const w='internal-garciloga';
const candidate={workspaceId:w,sourceRef:'apollo_123',companyName:'Compañía Ejemplo',contactEmail:'rh@ejemplo.mx'};
const account={workspaceId:w,id:'crm-1',name:'Compañía Ejemplo',stage:'lead',contactEmails:['rh@ejemplo.mx']};
const plan=(opts={})=>reconcileApolloToHarkat({workspaceId:w,candidates:[candidate],accounts:[],links:[],suppressions:[],...opts});
const state=(p)=>plan(p)[0].disposition;
test('no implicit sends or CRM writes; unseen lead is review-only',()=>{
 assert.deepEqual(plan(),[{sourceRef:candidate.sourceRef,disposition:'new_prospect_review',accountIds:[]}]);
});
test('exact email match reconciles an existing lead',()=>{
 assert.deepEqual(plan({accounts:[account]})[0],{sourceRef:candidate.sourceRef,disposition:'existing_account',accountIds:['crm-1']});
});
test('existing won customer is never a new sales prospect',()=>{
 assert.equal(state({accounts:[{...account,stage:'won'}]}),'existing_customer');
});
test('company name only match requires review, never merge',()=>{
 assert.equal(state({accounts:[{...account,contactEmails:['other@ejemplo.mx']}]}),'company_review');
});
test('multiple contacts with same email fail closed',()=>{
 assert.equal(state({accounts:[account,{...account,id:'crm-2'}]}),'ambiguous_contact');
});
test('link resolves only when matching account exists in same workspace',()=>{
 const link={workspaceId:w,sourceRef:candidate.sourceRef,accountId:'crm-1'};
 assert.equal(state({links:[link],accounts:[account]}),'linked_existing');
 assert.equal(state({links:[link]}),'link_conflict');
 assert.equal(state({links:[{...link,workspaceId:'another'}]}),'new_prospect_review');
});
test('explicit suppression wins over known CRM account',()=>{
 assert.equal(state({accounts:[account],suppressions:[{workspaceId:w,contactEmail:'RH@Ejemplo.MX'}]}),'suppressed');
 assert.equal(state({suppressions:[{workspaceId:w,sourceRef:candidate.sourceRef}]}),'suppressed');
});
test('batch duplicate reference or contact email is held for review',()=>{
 const result=plan({candidates:[candidate,candidate,{...candidate,sourceRef:'apollo_999'}]});
 assert.deepEqual(result.map(x=>x.disposition),['new_prospect_review','duplicate_in_batch','duplicate_in_batch']);
});
test('different workspaces are isolated',()=>{
 assert.equal(state({accounts:[{...account,workspaceId:'other'}],links:[{workspaceId:'other',sourceRef:candidate.sourceRef,accountId:'crm-1'}],suppressions:[{workspaceId:'other',contactEmail:candidate.contactEmail}]}),'new_prospect_review');
 assert.equal(state({candidates:[{...candidate,workspaceId:'other'}]}),'invalid_candidate');
});
test('unusable email and external reference do not proceed',()=>{
 assert.equal(state({candidates:[{...candidate,contactEmail:null}]}),'missing_usable_email');
 assert.equal(state({candidates:[{...candidate,contactEmail:'invalid'}]}),'missing_usable_email');
 assert.equal(state({candidates:[{...candidate,sourceRef:'user@email.mx'}]}),'invalid_candidate');
});
test('batch size limit and tenant identity fail closed',()=>{
 assert.throws(()=>reconcileApolloToHarkat({workspaceId:'',candidates:[],accounts:[],links:[],suppressions:[]}),/WORKSPACE_REQUIRED/);
 assert.throws(()=>plan({candidates:Array.from({length:101},(_,i)=>({...candidate,sourceRef:`a${i}`}))}),/PREVIEW_LIMIT/);
});
