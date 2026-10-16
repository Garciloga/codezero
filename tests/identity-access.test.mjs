import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveOrganizationPermissions, readOrganizationPermissions} from '../lib/identity-access/permission-policy.mjs';
import {isSameOriginMutation, revokeAllSessions} from '../lib/identity-access/session-security.mjs';

const ORG = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TEAM = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const base = (role='learner') => ({actorId:USER,organizationId:ORG,profileStatus:'active',organizationActive:true,
  membership:{organization_id:ORG,user_id:USER,role,active:true,can_brand:false},grants:[]});
const grant = (overrides={}) => ({organization_id:ORG,user_id:USER,team_id:TEAM,can_view:true,can_invite:false,...overrides});

test('role permissions remain least privilege', () => {
 for (const role of ['owner','admin']) {
  const d = resolveOrganizationPermissions(base(role));
  assert.equal(d.permissions.canManageMembers, true);
  assert.equal(d.permissions.canInviteToDelegatedTeams, true);
 }
 for (const role of ['manager','supervisor']) {
  const d = resolveOrganizationPermissions(base(role));
  assert.equal(d.permissions.canViewScopedTeams, true);
  assert.equal(d.permissions.canManageOrganization, false);
  assert.equal(d.permissions.canManageMembers, false);
  assert.equal(d.permissions.canInviteToDelegatedTeams, false);
 }
 const learner = resolveOrganizationPermissions(base());
 assert.deepEqual(learner.permissions,{canReadOwnMembership:true,canManageOrganization:false,canManageMembers:false,
  canViewScopedTeams:false,canInviteToDelegatedTeams:false,canCustomizeBrand:false});
});

test('delegations are strictly actor-, organization-, and team-scoped', () => {
 const withGrants = grants => resolveOrganizationPermissions({...base(),grants}).permissions;
 assert.equal(withGrants([grant()]).canViewScopedTeams,true);
 assert.equal(withGrants([grant({can_view:false,can_invite:true})]).canInviteToDelegatedTeams,true);
 for (const mismatch of [{organization_id:OTHER},{user_id:OTHER},{team_id:'bad'},{can_view:1}]) {
  const d = withGrants([grant(mismatch)]);
  assert.equal(d.canViewScopedTeams, false);
  assert.equal(d.canInviteToDelegatedTeams, false);
 }
 assert.equal(withGrants([grant({can_view:false,can_invite:false})]).canViewScopedTeams,false);
 assert.equal(resolveOrganizationPermissions({...base(),membership:{...base().membership,can_brand:true}}).permissions.canCustomizeBrand,true);
});

test('inactive, unknown, malformed, cross-org memberships are denied', () => {
 const invalid=[{profileStatus:'suspended'},{organizationActive:false},{actorId:OTHER},{organizationId:'bad'},
  {membership:null},{membership:{...base().membership,user_id:OTHER}},
  {membership:{...base().membership,organization_id:OTHER}},
  {membership:{...base().membership,active:false}},
  {membership:{...base().membership,role:'platform_admin'}}];
 for (const variant of invalid) assert.equal(resolveOrganizationPermissions({...base(),...variant}),null);
 assert.equal(resolveOrganizationPermissions(null),null);
});

function fakeClient({profile={id:USER,status:'active'}, organization={id:ORG,active:true}, membership=base().membership,
                    grants=[grant()], errors={}, throwOnRead=false}={}) {
 const queries=[];
 const rows={profiles:[profile],organizations:[organization],organization_memberships:[membership],organization_team_grants:grants};
 return {queries,from(table) {
  if(throwOnRead) throw Error('unavailable');
  if(!Object.hasOwn(rows,table)) throw Error('unrecognized table');
  const filters=[];let limit=Infinity;
  const q={select(){return q},eq(column,value){filters.push([column,value]);return q},limit(n){limit=n;return q},
   async maybeSingle(){queries.push({table,filters,limit});return {data:rows[table].find(row=>row && filters.every(([key,v])=>row[key]===v))??null,error:errors[table]??null}},
   then(onResolve,onReject){queries.push({table,filters,limit});return Promise.resolve({data:rows[table].filter(row=>row && filters.every(([key,v])=>row[key]===v)).slice(0,limit),error:errors[table]??null}).then(onResolve,onReject)}};
  return q;
 }};
}

test('permission reader always queries active same-tenant membership and grants with RLS client',async()=>{
 const client=fakeClient();
 const r=await readOrganizationPermissions(client,USER,ORG);
 assert.equal(r.status,200);assert.equal(r.body.role,'learner');assert.equal(r.body.permissions.canViewScopedTeams,true);
 const membershipQuery=client.queries.find(q=>q.table==='organization_memberships');
 assert.deepEqual(membershipQuery.filters,[['organization_id',ORG],['user_id',USER],['active',true]]);
 const grants=client.queries.filter(q=>q.table==='organization_team_grants');
 assert.equal(grants.length,2);
 for (const g of grants) {assert.deepEqual(g.filters.slice(0,2),[['organization_id',ORG],['user_id',USER]]);assert.equal(g.limit,1);}
});

test('permission reader fails closed on errors, suspension and other tenants',async()=>{
 assert.equal((await readOrganizationPermissions(fakeClient(),USER,'invalid')).status,400);
 assert.equal((await readOrganizationPermissions(fakeClient({organization:null}),USER,ORG)).status,403);
 assert.equal((await readOrganizationPermissions(fakeClient({profile:{id:USER,status:'suspended'}}),USER,ORG)).status,403);
 assert.equal((await readOrganizationPermissions(fakeClient({membership:{...base().membership,organization_id:OTHER}}),USER,ORG)).status,403);
 assert.equal((await readOrganizationPermissions(fakeClient({errors:{organization_team_grants:{message:'rls error'}}}),USER,ORG)).status,503);
 assert.equal((await readOrganizationPermissions(fakeClient({throwOnRead:true}),USER,ORG)).status,503);
});

test('global session revocation requires verified user and propagates auth failures',async()=>{
 let scope=null;
 const client=(hasUser=true,error=null) => ({auth:{getUser:async()=>({data:{user:hasUser?{id:USER}:null},error}),
   signOut:async args=>{scope=args.scope;return {error:null}}}});
 assert.equal(await revokeAllSessions(client()),204);assert.equal(scope,'global');
 scope=null;assert.equal(await revokeAllSessions(client(false)),401);assert.equal(scope,null);
 assert.equal(await revokeAllSessions(client(true,{message:'invalid'})),401);
 assert.equal(await revokeAllSessions({auth:{getUser:async()=>({data:{user:{id:USER}},error:null}),signOut:async()=>({error:{message:'down'}})}}),503);
});

test('session mutation rejects missing, cross-origin, insecure and forwarded-host requests',()=>{
 const req=(url,origin,extra={})=>new Request(url,{headers:{...(origin?{origin}:{}),...extra}});
 assert.equal(isSameOriginMutation(req('https://garciloga.example/api/identity-access/sessions','https://garciloga.example')),true);
 assert.equal(isSameOriginMutation(req('https://garciloga.example/api/identity-access/sessions',null)),false);
 assert.equal(isSameOriginMutation(req('https://garciloga.example/api/identity-access/sessions','https://evil.example',{'x-forwarded-host':'evil.example'})),false);
 assert.equal(isSameOriginMutation(req('http://garciloga.example/api/identity-access/sessions','http://garciloga.example')),false);
 assert.equal(isSameOriginMutation(req('http://localhost:3000/api/identity-access/sessions','http://localhost:3000')),true);
});
