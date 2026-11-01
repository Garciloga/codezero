#!/usr/bin/env node
/**
 * Nara QA Master: transient real Supabase Auth + RLS check in QA build.
 * Runs ONLY for the exact QA Preview branch when explicitly opted in.
 * Does NOT certify browser E2E. Always attempts teardown, never prints secrets.
 */
import {createClient} from '@supabase/supabase-js';
import {QA_REF,QA_URL,makeRunId,provisionFixture,cleanupFixture} from '../lib/qa-master/provision.mjs';
import {runQASupportTicketJourney} from '../lib/qa-master/support-journey.mjs';
const env=process.env;
const branch='feat/nara-qa-master-modular-certification-20261031';
const enabled=env.GARCILOGA_QA_MASTER_AUTH_SMOKE==='1';
if(!enabled){
 console.log('NARA_QA_AUTH_SMOKE SKIPPED (opt-in disabled)');
 process.exit(0);
}
const required=[
 env.VERCEL_ENV==='preview',
 env.VERCEL_GIT_COMMIT_REF===branch,
 env.CODEZERO_ENVIRONMENT==='sandbox',
 env.GARCILOGA_QA_MASTER_ATTEST==='1',
 env.NEXT_PUBLIC_SUPABASE_URL===QA_URL,
 env.CODEZERO_SANDBOX_PROJECT_REF===QA_REF,
 typeof env.VERCEL_GIT_COMMIT_SHA==='string'&&/^[a-f0-9]{40}$/i.test(env.VERCEL_GIT_COMMIT_SHA),
 typeof env.SUPABASE_SECRET_KEY==='string'&&env.SUPABASE_SECRET_KEY.length>20,
 typeof env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY==='string'&&env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.length>20
];
if(!required.every(Boolean)){
 console.error('NARA_QA_AUTH_SMOKE BLOCKED: QA_PROJECT_OR_BRANCH_GUARD');
 process.exit(2);
}
const authConfig={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(QA_URL,env.SUPABASE_SECRET_KEY,authConfig);
const {error:adminError}=await admin.auth.admin.listUsers({page:1,perPage:1});
if(adminError){
 console.error('NARA_QA_AUTH_SMOKE BLOCKED: QA_ADMIN_CREDENTIAL_REJECTED');
 process.exit(2);
}
let fixture;
let outcome='BLOCKED',reason='SETUP_OR_AUTH_FAILURE',clean=false;
try{
 fixture=await provisionFixture(admin,{runId:makeRunId()});
 const accounts=Object.fromEntries(fixture.roles.map(r=>[r.role,r]));
 const orgA=fixture.organizations.find(o=>o.code==='A');
 const orgB=fixture.organizations.find(o=>o.code==='B');
 if(!orgA||!orgB||orgA.id===orgB.id)throw Error('INVALID_QA_TENANTS');
 async function authenticate(role){
  const r=accounts[role];
  const client=createClient(QA_URL,env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,authConfig);
  const {data,error}=await client.auth.signInWithPassword({email:r.email,password:r.password});
  if(error||data?.user?.id!==r.id||!data.session?.access_token)throw Error('QA_LOGIN_FAILED');
  const identity=await client.auth.getUser();
  if(identity.error||identity.data.user?.id!==r.id)throw Error('QA_SESSION_IDENTITY_FAILURE');
  return client;
 }
 const [learner,manager,owner,outsider]=await Promise.all(['learner','manager','owner','outsider'].map(authenticate));
 async function permittedTenant(client,orgId){
  const {data,error}=await client.from('organization_memberships')
   .select('organization_id,user_id,role').eq('organization_id',orgId);
  if(error)throw Error('QA_RLS_QUERY_FAILURE');
  return data??[];
 }
 const [learnA,learnB,managerA,ownerA,outA,outB]=await Promise.all([
  permittedTenant(learner,orgA.id),permittedTenant(learner,orgB.id),
  permittedTenant(manager,orgA.id),permittedTenant(owner,orgA.id),
  permittedTenant(outsider,orgA.id),permittedTenant(outsider,orgB.id)
 ]);
 if(!learnA.some(x=>x.user_id===accounts.learner.id)||
    !managerA.some(x=>x.user_id===accounts.manager.id)||
    !ownerA.some(x=>x.user_id===accounts.owner.id)||
    !outB.some(x=>x.user_id===accounts.outsider.id))
    throw Error('QA_OWN_MEMBERSHIP_MISSING');
 if(learnB.length||outA.length)throw Error('QA_CROSS_ORGANIZATION_RLS_LEAK');
 // Real denied-write E2E on disposable QA-only rows. SELECT alone is not
 // enough to prove that ordinary learners cannot promote themselves.
 async function attemptedWrite(client,orgId,userId){
  const attempt=await client.from('organization_memberships')
   .update({role:'owner'}).eq('organization_id',orgId).eq('user_id',userId)
   .select('user_id,role');
  if(attempt.error&&attempt.error.code!=='42501')
   throw Error('QA_WRITE_DENIAL_UNVERIFIED');
  return attempt.data??[];
 }
 const [promotion,crossCompany]=await Promise.all([
  attemptedWrite(learner,orgA.id,accounts.learner.id),
  attemptedWrite(learner,orgB.id,accounts.outsider.id),
 ]);
 if(promotion.length)throw Error('QA_ROLE_ESCALATION_WRITABLE');
 if(crossCompany.length)throw Error('QA_CROSS_COMPANY_WRITABLE');
 // A rejected mutation is not sufficient proof: inspect the persisted rows
 // with the QA-only administrative client before any PASS is declared.
 async function persistedMembership(orgId,userId){
  const {data,error}=await admin.from('organization_memberships')
   .select('role').eq('organization_id',orgId).eq('user_id',userId).maybeSingle();
  if(error||!data)throw Error('QA_WRITE_READBACK_UNAVAILABLE');
  return data.role;
 }
 const [learnerRole,outsiderRole]=await Promise.all([
  persistedMembership(orgA.id,accounts.learner.id),
  persistedMembership(orgB.id,accounts.outsider.id)
 ]);
 if(learnerRole!=='learner'||outsiderRole!=='owner')
  throw Error('QA_ROLE_MUTATION_PERSISTED');
 const {data:profileLeak,error:profileError}=await outsider.from('profiles')
  .select('id').eq('id',accounts.learner.id).maybeSingle();
 if(profileError||profileLeak)throw Error('QA_CROSS_USER_PROFILE_LEAK');

 // A user-editable profile must never be a path to platform owner privileges,
 // a different subscriber's identity or a paid plan.
 async function deniedProfileUpdate(client,targetId,patch){
  const attempt=await client.from('profiles').update(patch)
   .eq('id',targetId).select('id');
  if(attempt.error&&attempt.error.code!=='42501')
   throw Error('QA_PROFILE_WRITE_DENIAL_UNVERIFIED');
  if((attempt.data??[]).length)
   throw Error('QA_PROFILE_FORBIDDEN_WRITE_VISIBLE');
 }
 await deniedProfileUpdate(learner,accounts.learner.id,{role:'owner',plan_name:'pro'});
 await deniedProfileUpdate(outsider,accounts.learner.id,{full_name:'Nara QA forged name'});
 const {data:persistedProfile,error:profileReadError}=await admin.from('profiles')
  .select('role,plan_name,full_name').eq('id',accounts.learner.id).maybeSingle();
 if(profileReadError||!persistedProfile)
  throw Error('QA_PROFILE_WRITE_READBACK_UNAVAILABLE');
 if(persistedProfile.role!=='user'||persistedProfile.plan_name!=='starter'||
    persistedProfile.full_name!=='Nara QA learner')
  throw Error('QA_PROFILE_FORBIDDEN_WRITE_PERSISTED');
 console.log('NARA_QA_PROFILE_WRITE_GUARD PASS · owner_escalation=DENIED · paid_plan_change=DENIED · foreign_profile_write=DENIED');
 console.log('NARA_QA_NEGATIVE_RLS PASS · role_escalation=DENIED · cross_company_write=DENIED · profile_read=DENIED');
 if(env.GARCILOGA_QA_SUPPORT_SMOKE==='1'){
  const support=await runQASupportTicketJourney({
   admin,learner,outsider,actorId:accounts.learner.id,runId:fixture.runId
  });
  // Sanitized evidence only; never print ticket IDs, subjects or credentials.
  console.log('NARA_QA_SUPPORT_SMOKE '+support.status+' · '+support.code+
   ' · cleanup='+support.cleanup);
  if(support.status!=='PASS'||support.cleanup!=='PASS')
   throw Error('QA_SUPPORT_LIFECYCLE_FAILED');
 }
 const {error:signOutError}=await learner.auth.signOut();
 if(signOutError)throw Error('QA_SIGNOUT_ERROR');
 const {data:loggedOut}=await learner.auth.getSession();
 if(loggedOut.session)throw Error('QA_LOCAL_SESSION_NOT_CLEARED');
 const {data:ownerStillLogged,error:ownerError}=await owner.auth.getUser();
 if(ownerError||ownerStillLogged.user?.id!==accounts.owner.id)
  throw Error('QA_OTHER_SESSION_INVALIDATED');
 outcome='PASS';reason='FOUR_REAL_AUTH_USERS_TWO_ORGS_RLS_AND_LOGOUT';
}catch(e){
 outcome=e?.message==='QA_PARTIAL_TEARDOWN_UNVERIFIED'?'BLOCKED':'FAIL';
 const allowed=['INVALID_QA_TENANTS','QA_LOGIN_FAILED','QA_SESSION_IDENTITY_FAILURE',
 'QA_RLS_QUERY_FAILURE','QA_OWN_MEMBERSHIP_MISSING','QA_CROSS_ORGANIZATION_RLS_LEAK',
 'QA_SIGNOUT_ERROR','QA_LOCAL_SESSION_NOT_CLEARED','QA_OTHER_SESSION_INVALIDATED',
 'QA_PARTIAL_TEARDOWN_UNVERIFIED','QA_SUPPORT_LIFECYCLE_FAILED',
 'QA_WRITE_DENIAL_UNVERIFIED','QA_ROLE_ESCALATION_WRITABLE','QA_CROSS_COMPANY_WRITABLE',
 'QA_WRITE_READBACK_UNAVAILABLE','QA_ROLE_MUTATION_PERSISTED',
 'QA_CROSS_USER_PROFILE_LEAK','QA_PROFILE_WRITE_DENIAL_UNVERIFIED',
 'QA_PROFILE_FORBIDDEN_WRITE_VISIBLE','QA_PROFILE_WRITE_READBACK_UNAVAILABLE',
 'QA_PROFILE_FORBIDDEN_WRITE_PERSISTED'];
 reason=allowed.includes(e?.message)?e.message:'QA_FIXTURE_OR_TRANSIENT_FAILURE';
}finally{
 if(fixture){
  const result=await cleanupFixture(admin,fixture);
  clean=result.ok;
  if(!clean){outcome='BLOCKED';reason='QA_TEARDOWN_INCOMPLETE';}
 }
}
console.log('NARA_QA_AUTH_SMOKE '+outcome+' · '+reason+' · cleanup='+(clean?'PASS':'NEEDS_REVIEW')+
 ' · source='+env.VERCEL_GIT_COMMIT_SHA.slice(0,10));
if(outcome!=='PASS')process.exitCode=2;
