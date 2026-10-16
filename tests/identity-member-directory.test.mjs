import test from 'node:test';
import assert from 'node:assert/strict';
import {readManageableMemberships} from '../lib/identity-access/member-directory.mjs';
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ACTOR='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MEMBER='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const own=(role='owner')=>({organization_id:ORG,user_id:ACTOR,role,active:true,display_name:'Andrea',reports_to:null});
const other=()=>({organization_id:ORG,user_id:MEMBER,role:'learner',active:true,display_name:'Brenda',reports_to:ACTOR});
function client({profile={id:ACTOR,status:'active'}, organization={id:ORG,name:'Empresa A',active:true},
  actor=own(), members=[own(),other()], errors={},failTable=null}={}) {
 const rows={profiles:profile?[profile]:[],organizations:organization?[organization]:[],organization_memberships:members};
 const queries=[];
 return {queries,from(table){
  if(table===failTable)throw Error('not available');
  const predicates=[],filters=[];let cap=Infinity;
  const q={select(cols){return q},eq(col,val){filters.push([col,val]);predicates.push(row=>row[col]===val);return q},
   order(col){return q},limit(value){cap=value;return q},
   async maybeSingle(){queries.push({table,filters,cap});return {data:(table==='organization_memberships' && filters.some(([k,v])=>k==='user_id'&&v===ACTOR)?[actor]:rows[table]).find(row=>row && predicates.every(fn=>fn(row)))??null,error:errors[table]??null}},
   then(ok,fail){queries.push({table,filters,cap});return Promise.resolve({data:rows[table].filter(row=>row&&predicates.every(fn=>fn(row))).slice(0,cap),error:errors[table]??null}).then(ok,fail)}};
  return q;
 }};
}
test('owner reads a strictly scoped active directory without extraneous profile fields',async()=>{
 const c=client();const result=await readManageableMemberships(c,ACTOR,ORG);
 assert.equal(result.status,200);
 assert.equal(result.body.actorRole,'owner');
 assert.deepEqual(result.body.members,[
  {id:ACTOR,name:'Andrea',role:'owner',reportsTo:null},
  {id:MEMBER,name:'Brenda',role:'learner',reportsTo:ACTOR},
 ]);
 assert.ok(c.queries.filter(q=>q.table==='organization_memberships').every(q=>q.filters.some(([col,v])=>col==='organization_id'&&v===ORG)));
 assert.ok(c.queries.filter(q=>q.table==='organization_memberships'&&!q.filters.some(([col])=>col==='user_id')).every(q=>q.filters.some(([col,v])=>col==='active'&&v===true)));
});
test('active administrator is authorized but manager, supervisor and learner are forbidden',async()=>{
 for(const role of ['admin','owner'])assert.equal((await readManageableMemberships(client({actor:own(role)}),ACTOR,ORG)).status,200);
 for(const role of ['manager','supervisor','learner','platform_owner'])assert.equal((await readManageableMemberships(client({actor:own(role)}),ACTOR,ORG)).status,403);
});
test('invalid actor and org IDs, inactive profiles and companies deny',async()=>{
 assert.equal((await readManageableMemberships(client(),'wrong',ORG)).status,401);
 assert.equal((await readManageableMemberships(client(),ACTOR,'invalid')).status,400);
 assert.equal((await readManageableMemberships(client({profile:{id:ACTOR,status:'suspended'}}),ACTOR,ORG)).status,403);
 assert.equal((await readManageableMemberships(client({organization:{id:ORG,name:'Empresa A',active:false}}),ACTOR,ORG)).status,403);
 assert.equal((await readManageableMemberships(client({actor:null}),ACTOR,ORG)).status,403);
 assert.equal((await readManageableMemberships(client({actor:{...own(),organization_id:OTHER}}),ACTOR,ORG)).status,403);
});
test('foreign tenant and inactive rows cannot leak in response',async()=>{
 for(const entry of [{...other(),organization_id:OTHER},{...other(),active:false}]){
  const r=await readManageableMemberships(client({members:[own(),entry]}),ACTOR,ORG);
  assert.equal(r.status,200);
  assert.deepEqual(r.body.members,[{id:ACTOR,name:'Andrea',role:'owner',reportsTo:null}]);
 }
});
test('invalid visible member rows and duplicates fail closed',async()=>{
 for(const row of [
  {...other(),role:'administrator'},{...other(),display_name:''},
  {...other(),reports_to:MEMBER},{...other(),user_id:'not-uuid'},
 ])assert.equal((await readManageableMemberships(client({members:[own(),row]}),ACTOR,ORG)).status,503);
 assert.equal((await readManageableMemberships(client({members:[own(),other(),other()]}),ACTOR,ORG)).status,503);
});
test('missing or empty members list can be returned without guessing identities',async()=>{
 const r=await readManageableMemberships(client({members:[],actor:own()}),ACTOR,ORG);
 assert.equal(r.status,200);assert.deepEqual(r.body.members,[]);
});
test('failed RLS reads and unexpected data never produce a directory',async()=>{
 for(const table of ['profiles','organizations','organization_memberships']){
  assert.equal((await readManageableMemberships(client({errors:{[table]:{message:'private'}}}),ACTOR,ORG)).status,503);
  assert.equal((await readManageableMemberships(client({failTable:table}),ACTOR,ORG)).status,503);
 }
});
test('more than 200 active members fail closed instead of silently truncating the organization',async()=>{
 const rows=Array.from({length:201},(_,i)=>({...other(),user_id:'eeeeeeee-eeee-4eee-8eee-'+i.toString(16).padStart(12,'0')}));
 const r=await readManageableMemberships(client({members:rows}),ACTOR,ORG);
 assert.equal(r.status,503);
});
