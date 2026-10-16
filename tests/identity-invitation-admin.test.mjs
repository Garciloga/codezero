import test from 'node:test';
import assert from 'node:assert/strict';
import {readPendingInvitations,revokePendingInvitation,isIdentityUuid} from '../lib/identity-access/invitation-admin.mjs';
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FOREIGN='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ACTOR='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const INVITE='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const DATE=new Date('2026-10-16T16:00:00.000Z');
const invitation=(overrides={})=>({id:INVITE,organization_id:ORG,email:'invitado@example.test',role:'learner',
  accepted_at:null,accepted_user_id:null,revoked_at:null,expires_at:'2026-10-20T00:00:00Z',...overrides});
function client({role='owner',active=true,profileStatus='active',orgActive=true,orgId=ORG,
  invites=[invitation()],errors={},throwOn=null}={}) {
 const tables={profiles:[{id:ACTOR,status:profileStatus}],
   organizations:[{id:ORG,name:'Empresa Uno',active:orgActive}],
   organization_memberships:[{user_id:ACTOR,organization_id:orgId,role,active}],
   organization_invitations:invites};
 const queries=[];
 return {queries,from(table){
  if(throwOn===table)throw Error('unavailable');
  let limit=Infinity;const filters=[];
  const q={select(cols){return q},eq(k,v){filters.push([k,v,'eq']);return q},
    is(k,v){filters.push([k,v,'is']);return q},gt(k,v){filters.push([k,v,'gt']);return q},
    order(){return q},limit(n){limit=n;return q},
    async maybeSingle(){queries.push({table,filters,limit});return {data:rows()[0]??null,error:errors[table]??null}},
    then(resolve,reject){queries.push({table,filters,limit});return Promise.resolve({data:rows().slice(0,limit),error:errors[table]??null}).then(resolve,reject)}};
  function rows(){return tables[table].filter(row=>filters.every(([key,value,op])=>
    op==='gt'?new Date(row[key]).valueOf()>new Date(value).valueOf():op==='is'?row[key]===value:row[key]===value));}
  return q;
 }};
}
test('read pending invitations: only current organization owner/admin', async()=>{
 for(const role of ['owner','admin']){
  const c=client({role});const r=await readPendingInvitations(c,ACTOR,ORG,DATE);
  assert.equal(r.status,200);assert.deepEqual(r.invitations,[{id:INVITE,email:'invitado@example.test',role:'learner',expiresAt:'2026-10-20T00:00:00Z'}]);
  const queries=c.queries.filter(q=>q.table==='organization_invitations');assert.equal(queries.length,1);
  assert.ok(queries[0].filters.some(([k,v])=>k==='organization_id'&&v===ORG));
  assert.equal(queries[0].limit,101);
 }
});
test('manager, supervisor, learner, suspended, inactive membership and org all deny',async()=>{
 for(const role of ['manager','supervisor','learner','platform_admin'])
  assert.equal((await readPendingInvitations(client({role}),ACTOR,ORG,DATE)).status,403);
 for(const options of [{profileStatus:'inactive'},{active:false},{orgActive:false},{orgId:FOREIGN}])
  assert.equal((await readPendingInvitations(client(options),ACTOR,ORG,DATE)).status,403);
});
test('invalid identifiers fail closed before reading',async()=>{
 assert.equal(isIdentityUuid(ORG),true);assert.equal(isIdentityUuid('oops'),false);
 assert.equal((await readPendingInvitations(client(),'bad',ORG,DATE)).status,401);
 assert.equal((await readPendingInvitations(client(),ACTOR,'bad',DATE)).status,400);
});
test('list omits accepted, revoked, expired, and other tenant invitations',async()=>{
 const r=await readPendingInvitations(client({invites:[invitation(),invitation({id:FOREIGN,accepted_at:DATE.toISOString()}),invitation({id:FOREIGN,accepted_user_id:ACTOR}),invitation({id:FOREIGN,revoked_at:DATE.toISOString()}),invitation({id:FOREIGN,expires_at:'2025-01-01T00:00:00Z'}),invitation({id:FOREIGN,organization_id:FOREIGN})]}),ACTOR,ORG,DATE);
 assert.equal(r.status,200);assert.equal(r.invitations.length,1);
});
test('unexpected, duplicated, invalid visible invitation data must not be rendered',async()=>{
 for(const changes of [{email:'Not-an-email'},{email:'UPPER@example.test'},{role:'owner'},{expires_at:'bad'},
  {id:'invalid'},{organization_id:FOREIGN},{accepted_at:DATE.toISOString()},{revoked_at:DATE.toISOString()}]){
  const r=await readPendingInvitations(client({invites:[invitation(changes)]}),ACTOR,ORG,DATE);
  if(changes.organization_id===FOREIGN||changes.accepted_at||changes.revoked_at)assert.equal(r.status,200);
  else if(changes.expires_at==='bad')assert.equal(r.status,200); // query itself excludes the invalid expiry
  else assert.equal(r.status,503);
 }
 assert.equal((await readPendingInvitations(client({invites:[invitation(),invitation()]}),ACTOR,ORG,DATE)).status,503);
});
test('rate-like oversize and RLS errors return 503, never partial lists',async()=>{
 const invites=Array.from({length:101},(_,i)=>invitation({id:`00000000-0000-4000-8000-${i.toString(16).padStart(12,'0')}`}));
 assert.equal((await readPendingInvitations(client({invites}),ACTOR,ORG,DATE)).status,503);
 for(const table of ['profiles','organizations','organization_memberships','organization_invitations']){
  assert.equal((await readPendingInvitations(client({errors:{[table]:{message:'private'}}}),ACTOR,ORG,DATE)).status,503);
  assert.equal((await readPendingInvitations(client({throwOn:table}),ACTOR,ORG,DATE)).status,503);
 }
});
test('owner can revoke only an unaccepted, unrevoked and unexpired same-org invitation',async()=>{
 const calls=[];
 const result=await revokePendingInvitation(client(),ACTOR,ORG,INVITE,async args=>{calls.push(args);return {error:null}},DATE);
 assert.deepEqual(result,{status:204});assert.deepEqual(calls,[{p_org:ORG,p_actor:ACTOR,p_invite:INVITE}]);
});
test('foreign, expired, accepted, revoked and invalid invitations never reach RPC',async()=>{
 let calls=0;const invoke=async()=>{calls++;return {error:null}};
 assert.equal((await revokePendingInvitation(client(),ACTOR,ORG,FOREIGN,invoke,DATE)).status,404);
 assert.equal((await revokePendingInvitation(client(),'invalid',ORG,INVITE,invoke,DATE)).status,401);
 assert.equal((await revokePendingInvitation(client(),ACTOR,ORG,'bad',invoke,DATE)).status,400);
 assert.equal((await revokePendingInvitation(client({role:'manager'}),ACTOR,ORG,INVITE,invoke,DATE)).status,403);
 for(const changes of [{accepted_at:DATE.toISOString()},{accepted_user_id:ACTOR},{revoked_at:DATE.toISOString()},{expires_at:DATE.toISOString()}]){
  assert.equal((await revokePendingInvitation(client({invites:[invitation(changes)]}),ACTOR,ORG,INVITE,invoke,DATE)).status,409);
 }
 assert.equal(calls,0);
});
test('RPC errors, partial reply or outage fail closed',async()=>{
 for(const result of [undefined,null,{}, {data:null}, {error:{message:'private'}}]){
  const status=(await revokePendingInvitation(client(),ACTOR,ORG,INVITE,async()=>result,DATE)).status;
  assert.equal(status,result?.error?409:503);
 }
 assert.equal((await revokePendingInvitation(client(),ACTOR,ORG,INVITE,async()=>{throw Error('secret')},DATE)).status,503);
});
