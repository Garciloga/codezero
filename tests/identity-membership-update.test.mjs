import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMembershipChange,prepareMembershipChange,applyMembershipChange }
  from '../lib/identity-access/membership-update.mjs';
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FOREIGN='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADMIN='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const USER='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const MANAGER='ffffffff-ffff-4fff-8fff-ffffffffffff';
const change={organizationId:ORG,targetUserId:USER,role:'supervisor',active:true,reportsTo:MANAGER};
function client({actor=OWNER,role='owner',targetRole='learner',target=USER,profileStatus='active',orgActive=true,
                 actorActive=true,membershipActive=true,managerRole='manager',managerActive=true,errors={},exception=null}={}) {
 const rows={profiles:[{id:actor,status:profileStatus}],organizations:[{id:ORG,active:orgActive}],
   organization_memberships:[{organization_id:ORG,user_id:actor,role,active:actorActive},
     ...(membershipActive?[{organization_id:ORG,user_id:target,role:targetRole,active:true}]:[]),
     {organization_id:ORG,user_id:MANAGER,role:managerRole,active:managerActive}]};
 const queries=[];
 return {queries,from(table){if(exception===table)throw Error('db-unavailable');const where=[];const q={
   select(cols){queries.push({table,cols,where});return q},eq(k,v){where.push([k,v]);return q},
   async maybeSingle(){const data=rows[table].find(row=>where.every(([k,v])=>row[k]===v))??null;
     return {data,error:errors[table]??null}}};return q;
 }};
}
test('validated member mutation never accepts malformed IDs, self-report, arbitrary roles or nonboolean state',()=>{
 assert.equal(validateMembershipChange(change)?.active,true);
 for(const value of [{...change,organizationId:FOREIGN.slice(0,-1)},
  {...change,targetUserId:'../../../etc'}, {...change,role:'super-admin'},
  {...change,active:'true'}, {...change,reportsTo:USER},
  {...change,role:'owner'}, null,[],{...change,reportsTo:'bad'}]) {
   assert.equal(validateMembershipChange(value),null);
 }
 assert.equal(validateMembershipChange({...change,reportsTo:null})?.reportsTo,null);
});
test('authenticated organization owner may update a different member, using scoped reads',async()=>{
 const c=client();const result=await prepareMembershipChange(c,OWNER,change);
 assert.equal(result.status,200);assert.equal(result.change.targetUserId,USER);
 assert.ok(c.queries.some(q=>q.table==='organization_memberships'&&q.where.some(([k,v])=>k==='organization_id'&&v===ORG)));
});
test('a nonowner admin may change normal roles but never grant, change or disable an owner',async()=>{
 const c=client({actor:ADMIN,role:'admin'});
 assert.equal((await prepareMembershipChange(c,ADMIN,change)).status,200);
 assert.equal((await prepareMembershipChange(c,ADMIN,{...change,role:'owner',reportsTo:null})).status,403);
 assert.equal((await prepareMembershipChange(client({actor:ADMIN,role:'admin',targetRole:'owner'}),ADMIN,change)).status,403);
});
test('manager, supervisor, learner and unrecognized roles cannot mutate memberships',async()=>{
 for(const role of ['manager','supervisor','learner','platform_owner']) {
  const c=client({role});assert.equal((await prepareMembershipChange(c,OWNER,change)).status,403);
 }
});
test('inactive profiles, organizations, actor memberships and cross-tenant actors all deny',async()=>{
 assert.equal((await prepareMembershipChange(client({profileStatus:'suspended'}),OWNER,change)).status,403);
 assert.equal((await prepareMembershipChange(client({orgActive:false}),OWNER,change)).status,403);
 assert.equal((await prepareMembershipChange(client({actorActive:false}),OWNER,change)).status,403);
 assert.equal((await prepareMembershipChange(client(),FOREIGN,change)).status,403);
});
test('self role/deactivation changes and unknown target deny without RPC',async()=>{
 assert.equal((await prepareMembershipChange(client(),OWNER,{...change,targetUserId:OWNER,reportsTo:null})).status,403);
 assert.equal((await prepareMembershipChange(client({membershipActive:false}),OWNER,change)).status,404);
 assert.equal((await prepareMembershipChange(client(),OWNER,{...change,targetUserId:FOREIGN,reportsTo:null})).status,404);
});
test('reports-to must be an active authorized manager in the very same tenant',async()=>{
 for(const options of [{managerActive:false},{managerRole:'learner'}]) {
   assert.equal((await prepareMembershipChange(client(options),OWNER,change)).status,400);
 }
 assert.equal((await prepareMembershipChange(client(),OWNER,{...change,reportsTo:FOREIGN})).status,400);
});
test('DB errors and missing rows fail closed',async()=>{
 for(const table of ['profiles','organizations','organization_memberships']) {
  assert.equal((await prepareMembershipChange(client({errors:{[table]:{message:'private'}}}),OWNER,change)).status,503);
  assert.equal((await prepareMembershipChange(client({exception:table}),OWNER,change)).status,503);
 }
});
test('only after successful account and tenant checks, invoke the atomic RPC with a server-verified actor',async()=>{
 let args,called=0;
 const done=await applyMembershipChange(client(),OWNER,change,async value=>{called++;args=value;return {error:null}});
 assert.deepEqual(done,{status:204});assert.equal(called,1);
 assert.deepEqual(args,{p_org:ORG,p_actor:OWNER,p_target:USER,p_role:'supervisor',p_reports:MANAGER,p_active:true});
 assert.equal((await applyMembershipChange(client({role:'learner'}),OWNER,change,async()=>{called++;return {error:null}})).status,403);
 assert.equal(called,1);
});
test('RPC transactional errors never disclose reason or claim success',async()=>{
 assert.deepEqual(await applyMembershipChange(client(),OWNER,change,async()=>({error:{message:'LAST_ACTIVE_OWNER'}})),{status:409});
 assert.deepEqual(await applyMembershipChange(client(),OWNER,change,async()=>undefined),{status:503});
 assert.deepEqual(await applyMembershipChange(client(),OWNER,change,async()=>({data:null})),{status:503});
 assert.deepEqual(await applyMembershipChange(client(),OWNER,change,async()=>{throw Error('private') }),{status:503});
});
