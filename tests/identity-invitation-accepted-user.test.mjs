import test from 'node:test';
import assert from 'node:assert/strict';
import {readPendingInvitations, revokePendingInvitation} from '../lib/identity-access/invitation-admin.mjs';
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTOR='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INVITE='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ACCEPTED='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const NOW=new Date('2026-10-16T19:00:00.000Z');
const invitation=(patch={})=>({id:INVITE,organization_id:ORG,email:'test@example.test',role:'learner',
  accepted_at:null,accepted_user_id:null,revoked_at:null,expires_at:'2026-10-20T00:00:00Z',...patch});
function mockClient({records=[invitation()],role='owner',errors={}}={}) {
  const queries=[];
  const rows={profiles:[{id:ACTOR,status:'active'}],organizations:[{id:ORG,name:'Test Org',active:true}],
    organization_memberships:[{organization_id:ORG,user_id:ACTOR,role,active:true}],organization_invitations:records};
  return {queries,from(table){const where=[];let cap=Infinity;
    const query={select(cols){queries.push({table,cols,where});return query},eq(k,v){where.push([k,v,'eq']);return query},
      is(k,v){where.push([k,v,'is']);return query},gt(k,v){where.push([k,v,'gt']);return query},
      order(){return query},limit(n){cap=n;return query},
      async maybeSingle(){return {data:filtered()[0]??null,error:errors[table]??null}},
      then(resolve,reject){return Promise.resolve({data:filtered().slice(0,cap),error:errors[table]??null}).then(resolve,reject)}};
    function filtered(){return rows[table].filter(row=>where.every(([k,v,op])=>op==='gt'?Date.parse(row[k])>Date.parse(v):row[k]===v));}
    return query;
  }};
}
test('unaccepted invitation appears and query explicitly requires no accepting user',async()=>{
  const c=mockClient();const res=await readPendingInvitations(c,ACTOR,ORG,NOW);
  assert.equal(res.status,200);assert.equal(res.invitations.length,1);
  const select=c.queries.find(x=>x.table==='organization_invitations');
  assert.ok(select.cols.includes('accepted_user_id'));
  assert.ok(select.where.some(([k,v,op])=>k==='accepted_user_id'&&v===null&&op==='is'));
});
test('list does not display a partially accepted invitation even if accepted_at is null',async()=>{
  const c=mockClient({records:[invitation({accepted_user_id:ACCEPTED})]});
  const res=await readPendingInvitations(c,ACTOR,ORG,NOW);
  assert.equal(res.status,200);assert.deepEqual(res.invitations,[]);
});
test('revocation blocks partially accepted invitation before elevated RPC',async()=>{
  let invoked=0;
  const c=mockClient({records:[invitation({accepted_user_id:ACCEPTED})]});
  const res=await revokePendingInvitation(c,ACTOR,ORG,INVITE,async()=>{invoked++;return {error:null}},NOW);
  assert.equal(res.status,409);assert.equal(invoked,0);
});
test('revocation still succeeds for valid pending invitation with server actor ID',async()=>{
  let args;
  const res=await revokePendingInvitation(mockClient(),ACTOR,ORG,INVITE,async x=>{args=x;return {error:null}},NOW);
  assert.equal(res.status,204);assert.deepEqual(args,{p_org:ORG,p_actor:ACTOR,p_invite:INVITE});
});
test('malformed privileged RPC replies never masquerade as success',async()=>{
  for(const reply of [undefined,null,{}, {error:undefined}, {error:false}, {error:0}, {error:''}]){
    const res=await revokePendingInvitation(mockClient(),ACTOR,ORG,INVITE,async()=>reply,NOW);
    assert.notEqual(res.status,204,JSON.stringify(reply));
  }
});
test('real PostgREST-shaped rejection becomes generic conflict',async()=>{
  const res=await revokePendingInvitation(mockClient(),ACTOR,ORG,INVITE,async()=>({error:{message:'private SQL details'}}),NOW);
  assert.equal(res.status,409);
});
test('different tenant and nonadmin roles cannot invoke elevated RPC',async()=>{
  let called=0;
  const invoke=async()=>{called++;return {error:null}};
  assert.equal((await revokePendingInvitation(mockClient({role:'manager'}),ACTOR,ORG,INVITE,invoke,NOW)).status,403);
  assert.equal((await revokePendingInvitation(mockClient(),ACTOR,ORG,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',invoke,NOW)).status,404);
  assert.equal(called,0);
});
