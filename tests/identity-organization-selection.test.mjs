import test from 'node:test';
import assert from 'node:assert/strict';
import {readOwnOrganizations, authorizeOrganizationSelection, validOrganizationSelectionId, ORGANIZATION_CONTEXT_COOKIE} from '../lib/identity-access/organization-selection.mjs';
const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ORG = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORG2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const membership = (org=ORG, overrides={})=>({organization_id:org,user_id:USER,role:'learner',active:true,...overrides});
const company = (id=ORG,name='Organización A',overrides={})=>({id,name,active:true,...overrides});
function client({profile={id:USER,status:'active'},memberships=[membership()],organizations=[company()],errors={},throwOn=null}={}) {
 const rows={profiles:profile===null?[]:[profile], organization_memberships:memberships, organizations};
 const queries=[];
 return {queries,from(table) {
  if(table===throwOn) throw Error('database offline');
  const predicates=[];
  let limit=Infinity;
  const q={select(columns){queries.push({table,columns,filters:predicates,limit:()=>limit});return q},
    eq(key,value){predicates.push(row=>row[key]===value);return q},
    in(key,values){predicates.push(row=>values.includes(row[key]));return q},
    limit(count){limit=count;return q},
    async maybeSingle(){return {data:rows[table].filter(row=>predicates.every(fn=>fn(row)))[0]??null,error:errors[table]??null}},
    then(resolve,reject){return Promise.resolve({data:rows[table].filter(row=>predicates.every(fn=>fn(row))).slice(0,limit),error:errors[table]??null}).then(resolve,reject)}
  };return q;
 }};
}
test('only a confirmed active account can enumerate its own memberships',async()=>{
 assert.deepEqual(await readOwnOrganizations(client(), 'invalid'),{status:401});
 for(const profile of [null,{id:OTHER,status:'active'},{id:USER,status:'inactive'}]) {
  assert.deepEqual(await readOwnOrganizations(client({profile}),USER),{status:403});
 }
});
test('two active organizations are returned with only name, own role and own ID',async()=>{
 const c=client({memberships:[membership(ORG),membership(ORG2,{role:'manager'})],organizations:[company(ORG2,'Zeta'),company(ORG,'Alfa')]});
 const r=await readOwnOrganizations(c,USER);
 assert.equal(r.status,200);
 assert.deepEqual(r.organizations,[{id:ORG,name:'Alfa',role:'learner'},{id:ORG2,name:'Zeta',role:'manager'}]);
 assert.equal(c.queries.find(q=>q.table==='organization_memberships').limit(),201);
 assert.equal(c.queries.find(q=>q.table==='organizations').limit(),201);
});
test('inactive company or missing RLS visibility never becomes selectable',async()=>{
 const c=client({memberships:[membership(ORG),membership(ORG2)],organizations:[company(ORG),company(ORG2,'Second',{active:false})]});
 assert.deepEqual((await readOwnOrganizations(c,USER)).organizations,[{id:ORG,name:'Organización A',role:'learner'}]);
 assert.deepEqual(await authorizeOrganizationSelection(c,USER,ORG2),{status:403});
 assert.deepEqual(await authorizeOrganizationSelection(c,USER,ORG),{status:204});
});
test('other-tenant and forged membership responses fail closed',async()=>{
 for(const bad of [membership(ORG,{user_id:OTHER}),membership(ORG,{active:false})]){
  assert.deepEqual(await readOwnOrganizations(client({memberships:[bad]}),USER),{status:200,organizations:[]});
 }
 for(const bad of [membership('bad'),membership(ORG,{role:'root'})]){
  assert.equal((await readOwnOrganizations(client({memberships:[bad]}),USER)).status,503);
 }
 for(const bad of [company(OTHER,'Foreign'),company(ORG,'x'),company(ORG,'Owned',{active:false})]){
  const result=await readOwnOrganizations(client({organizations:[bad]}),USER);
  assert.ok(result.status===200 || result.status===503);
 }
});
test('malformed IDs and unaffiliated organization cannot switch context',async()=>{
 assert.equal(validOrganizationSelectionId(ORG),true);
 assert.equal(validOrganizationSelectionId('bad'),false);
 assert.equal(ORGANIZATION_CONTEXT_COOKIE,'codezero_organization');
 assert.deepEqual(await authorizeOrganizationSelection(client(),USER,'../evil'),{status:400});
 assert.deepEqual(await authorizeOrganizationSelection(client(),USER,OTHER),{status:403});
});
test('database read errors, corrupt duplicates and oversized membership collections fail closed',async()=>{
 for(const table of ['profiles','organization_memberships','organizations']) {
  assert.equal((await readOwnOrganizations(client({errors:{[table]:{message:'denied'}}}),USER)).status,503);
  assert.equal((await readOwnOrganizations(client({throwOn:table}),USER)).status,503);
 }
 assert.equal((await readOwnOrganizations(client({memberships:[membership(),membership()]}),USER)).status,503);
 assert.equal((await readOwnOrganizations(client({organizations:[company(),company()]}),USER)).status,503);
 const many=Array.from({length:201},(_,i)=>membership(ORG,{organization_id:'00000000-0000-4000-8000-'+i.toString(16).padStart(12,'0')}));
 assert.equal((await readOwnOrganizations(client({memberships:many}),USER)).status,503);
});
test('no organizations is a normal empty state, not a privilege',async()=>{
 const c=client({memberships:[],organizations:[]});
 assert.deepEqual(await readOwnOrganizations(c,USER),{status:200,organizations:[]});
 assert.deepEqual(await authorizeOrganizationSelection(c,USER,ORG),{status:403});
});
