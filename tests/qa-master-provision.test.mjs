import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {QA_REF,QA_URL,QA_ROLES,verifyQATarget,makeRunId,qaIdentity,validateManifest,provisionFixture,cleanupFixture} from '../lib/qa-master/provision.mjs';

function fakeAdmin({failAt=null,pretendAuthDeleted=false,pretendOrgDeleted=false,pretendProfileDeleted=false}={}){
 const state={accounts:[],profiles:[],organizations:[],memberships:[],revoked:[],rebuild:[]};
 const res=data=>({data,error:null});
 let opCount=0;
 const fail=kind=>{if(++opCount===failAt)throw Error('QA_MOCK_'+kind+'_FAILURE');};
 const admin={
  auth:{admin:{
   async createUser({email,password,email_confirm}){
    fail('AUTH');assert.ok(email.endsWith('@example.invalid'));assert.equal(email_confirm,true);
    assert.ok(password.length>=40);const user={id:randomUUID(),email};
    state.accounts.push(user);return res({user});
   },
   async deleteUser(id){state.revoked.push(id);if(!pretendAuthDeleted){state.accounts=state.accounts.filter(x=>x.id!==id);if(!pretendProfileDeleted)state.profiles=state.profiles.filter(x=>x.id!==id);}return res({});},
   async getUserById(id){const user=state.accounts.find(x=>x.id===id);return user?res({user}):{data:{user:null},error:{status:404}};}
  }},
  from(table){
   if(table==='profiles')return {
    async upsert(row){fail('PROFILE');assert.equal(row.status,'active');state.profiles.push(row);return res([row]);},
    select(){return {eq(key,id){return {async maybeSingle(){return res(state.profiles.find(x=>x.id===id)??null);}}}}}
   };
   if(table==='organizations')return {
    insert(row){return {async select(){fail('ORG');const id=randomUUID();state.organizations.push({...row,id});return res([{id}]);}}},
    delete(){return {eq(key,id){return {async eq(name,val){if(!pretendOrgDeleted)state.organizations=state.organizations.filter(x=>x.id!==id||x.name!==val);return res({});}}}}},
    select(){return {eq(key,id){return {async maybeSingle(){return res(state.organizations.find(x=>x.id===id)??null);}}}}}
   };
   if(table==='organization_memberships')return {
    async insert(row){fail('MEMBERSHIP');state.memberships.push(row);return res(row);},
    select(){return {eq(key,id){return {count:state.memberships.filter(x=>x.organization_id===id&&state.organizations.some(o=>o.id===id)).length,error:null};}}}
   };
   throw Error('UNKNOWN_TABLE');
  },
  async rpc(method,args){assert.equal(method,'rebuild_organization_access');state.rebuild.push(args.p_org);return res({});}
 };
 return {admin,state};
}
test('QA provisioner fails closed for production or missing explicit opt-in',()=>{
 assert.throws(()=>verifyQATarget('https://kwfzhpapvpdatdfwhouf.supabase.co',QA_REF,'1'),/QA_ONLY/);
 assert.throws(()=>verifyQATarget(QA_URL,'kwfzhpapvpdatdfwhouf','1'),/QA_ONLY/);
 assert.throws(()=>verifyQATarget(QA_URL,QA_REF,'0'),/QA_ONLY/);
 assert.doesNotThrow(()=>verifyQATarget(QA_URL,QA_REF,'1'));
 const id=makeRunId(new Date('2026-10-31T00:00:00Z'),n=>Buffer.alloc(n,0xab));
 assert.equal(id,'20261031-ababababab');
 assert.throws(()=>qaIdentity('admin',id),/INVALID/);
 assert.equal(qaIdentity('learner',id,n=>Buffer.alloc(n,0xaa)).email,
  'nara-qa-'+id+'-learner@example.invalid');
});
test('provisioner creates exactly four fresh Auth roles in two isolated organizations',async()=>{
 const {admin,state}=fakeAdmin();
 const manifest=await provisionFixture(admin,{runId:'20261031-abcdef0123',random:n=>Buffer.alloc(n,0x77)});
 assert.equal(validateManifest(manifest),true);
 assert.equal(manifest.roles.length,4);
 const learner=manifest.roles.find(x=>x.role==='learner');
 assert.equal(state.profiles.find(x=>x.id===learner.id).plan_name,'starter');
 for(const role of manifest.roles.filter(x=>x.role!=='learner'))assert.equal(state.profiles.find(x=>x.id===role.id).plan_name,'free');
 assert.equal(manifest.organizations.length,2);
 assert.equal(state.accounts.length,4);
 assert.equal(state.memberships.length,4);
 assert.deepEqual(state.memberships.map(m=>m.role),['owner','manager','learner','owner']);
 assert.equal(state.memberships[1].reports_to,state.memberships[0].user_id);
 assert.equal(state.memberships[2].reports_to,state.memberships[1].user_id);
 assert.notEqual(state.memberships[0].organization_id,state.memberships[3].organization_id);
 assert.equal(state.rebuild.length,2);
 assert.equal(await cleanupFixture(admin,manifest).then(r=>r.ok),true);
 assert.equal(state.revoked.length,4);
 assert.equal(state.organizations.length,0);
});
test('invalid or altered teardown manifest is rejected before touching users',async()=>{
 const {admin}=fakeAdmin();
 const manifest=await provisionFixture(admin,{runId:'20261031-123456789a',random:n=>Buffer.alloc(n,0x55)});
 const altered=structuredClone(manifest);altered.roles[0].email='somebody@real-customer.com';
 assert.throws(()=>validateManifest(altered),/UNTRUSTED_QA_MANIFEST/);
 altered.roles[0].email=manifest.roles[0].email;
 altered.organizations[0].name='Real Company';
 assert.throws(()=>validateManifest(altered),/UNTRUSTED_QA_MANIFEST/);
});
test('a partial provision failure triggers cleanup of newly created QA identities',async()=>{
 const {admin,state}=fakeAdmin({failAt:8});
 await assert.rejects(provisionFixture(admin,{runId:'20261031-1010101010'}),/QA_MOCK/);
 assert.equal(state.accounts.length,0);
 assert.equal(state.organizations.length,0);
});
test('setup entrypoint exposes a safe no-network plan, not a token or password',()=>{
 const p=new URL('../scripts/qa-master-provision.mjs',import.meta.url);
 const result=spawnSync(process.execPath,[fileURLToPath(p),'--plan'],{encoding:'utf8',timeout:7000});
 assert.equal(result.status,0);
 assert.match(result.stdout,/4 isolated Auth users/);
 assert.doesNotMatch(result.stdout,/https:\/\/|token|password|@example.invalid/i);
 const src=readFileSync(p,'utf8');
 assert.match(src,/GARCILOGA_QA_SERVICE_ROLE_KEY/);
 assert.match(src,/verifyQATarget/);
 assert.match(src,/realpathSync/);
 assert.match(src,/validateManifest/);
 assert.match(src,/REMOTE_AUTH_MISMATCH/);
 assert.match(src,/REMOTE_ORG_MISMATCH/);
 assert.doesNotMatch(src,/kwfzhpapvpdatdfwhouf/);
});

test('cleanup never reports PASS when Auth returns success without deleting the QA user',async()=>{
 const {admin}=fakeAdmin({pretendAuthDeleted:true});
 const manifest=await provisionFixture(admin,{runId:'20261031-1122334455'});
 const outcome=await cleanupFixture(admin,manifest);
 assert.equal(outcome.ok,false);
 assert.ok(outcome.failures.includes('AUTH_USER_STILL_PRESENT_OR_UNVERIFIED'));
});
test('cleanup never reports PASS when an organization deletion is acknowledged but remains',async()=>{
 const {admin}=fakeAdmin({pretendOrgDeleted:true});
 const manifest=await provisionFixture(admin,{runId:'20261031-5566778899'});
 const outcome=await cleanupFixture(admin,manifest);
 assert.equal(outcome.ok,false);
 assert.ok(outcome.failures.includes('ORGANIZATION_STILL_PRESENT_OR_UNVERIFIED'));
});

test('a setup error with unverified rollback blocks QA rather than hiding orphan accounts',async()=>{
 const {admin,state}=fakeAdmin({failAt:8,pretendAuthDeleted:true});
 await assert.rejects(
  provisionFixture(admin,{runId:'20261031-2468abcdef'}),
  /QA_PARTIAL_TEARDOWN_UNVERIFIED/
 );
 assert.ok(state.accounts.length>0); // mock deliberately simulates missing deletes
});

test('cleanup blocks certification when a QA profile survives successful Auth deletion',async()=>{
 const {admin,state}=fakeAdmin({pretendProfileDeleted:true});
 const manifest=await provisionFixture(admin,{runId:'20261031-12345abcde'});
 const outcome=await cleanupFixture(admin,manifest);
 assert.equal(state.accounts.length,0);
 assert.ok(state.profiles.length>0);
 assert.equal(outcome.ok,false);
 assert.ok(outcome.failures.includes('PROFILE_STILL_PRESENT_OR_UNVERIFIED'));
});
