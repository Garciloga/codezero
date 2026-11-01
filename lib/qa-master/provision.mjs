import {randomBytes} from 'node:crypto';
export const QA_REF='lfbviwinvgcydgcpfezp';
export const QA_URL='https://lfbviwinvgcydgcpfezp.supabase.co';
export const QA_ROLES=Object.freeze(['learner','manager','owner','outsider']);
export function verifyQATarget(url,ref,allow){
 if(url!==QA_URL||ref!==QA_REF||allow!=='1')throw Error('QA_ONLY_TARGET_REQUIRED');
}
export function makeRunId(now=new Date(),random=randomBytes){
 const time=now.toISOString().slice(0,10).replaceAll('-','');
 return time+'-'+random(5).toString('hex');
}
export function qaIdentity(role,runId,random=randomBytes){
 if(!QA_ROLES.includes(role)||!/^\d{8}-[0-9a-f]{10}$/.test(runId))throw Error('INVALID_QA_FIXTURE_ID');
 return {role,email:'nara-qa-'+runId+'-'+role+'@example.invalid',
   password:random(36).toString('base64url'),full_name:'Nara QA '+role};
}
export function validateManifest(manifest){
 if(manifest?.schemaVersion!==1||manifest?.projectRef!==QA_REF||
    !/^\d{8}-[0-9a-f]{10}$/.test(manifest?.runId??'')||
    manifest?.roles?.length!==QA_ROLES.length)throw Error('UNTRUSTED_QA_MANIFEST');
 const ids=new Set();
 for(const r of manifest.roles){
  if(!QA_ROLES.includes(r.role)||r.email!=='nara-qa-'+manifest.runId+'-'+r.role+'@example.invalid'||
   !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(r.id)||ids.has(r.id))throw Error('UNTRUSTED_QA_MANIFEST');
  ids.add(r.id);
 }
 if(ids.size!==QA_ROLES.length||new Set(manifest.roles.map(x=>x.role)).size!==QA_ROLES.length)throw Error('UNTRUSTED_QA_MANIFEST');
 for(const org of manifest.organizations??[]){
  if(!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(org.id)||
   org.name!=='Nara QA '+manifest.runId+' '+org.code||!['A','B'].includes(org.code))throw Error('UNTRUSTED_QA_MANIFEST');
 }
 if(manifest.organizations?.length!==2||new Set(manifest.organizations.map(x=>x.code)).size!==2)throw Error('UNTRUSTED_QA_MANIFEST');
 return true;
}
export async function provisionFixture(admin,{runId,random=randomBytes}){
 const roles=[],organizations=[];
 const record=(operation,result)=>{
  if(result.error)throw Error('QA_SETUP_'+operation+'_FAILED');
  return result.data;
 };
 try{
  for(const role of QA_ROLES){
   const identity=qaIdentity(role,runId,random);
   const data=record('AUTH',await admin.auth.admin.createUser({
    email:identity.email,password:identity.password,email_confirm:true,
    user_metadata:{full_name:identity.full_name}
   }));
   if(!data?.user?.id)throw Error('QA_SETUP_NO_AUTH_ID');
   roles.push({...identity,id:data.user.id});
   // Only newly created identities. No updates to existing accounts.
   record('PROFILE',await admin.from('profiles').upsert({
    id:data.user.id,email:identity.email,full_name:identity.full_name,
    status:'active',role:role==='owner'?'owner':'user',plan_name:role==='learner'?'starter':'free'
   },{onConflict:'id'}));
  }
  for(const code of ['A','B']){
   const name='Nara QA '+runId+' '+code;
   const rows=record('ORG',await admin.from('organizations').insert({name,active:true}).select('id'));
   if(!Array.isArray(rows)||rows.length!==1||!rows[0].id)throw Error('QA_SETUP_NO_ORG_ID');
   organizations.push({code,name,id:rows[0].id});
  }
  const byRole=role=>roles.find(r=>r.role===role).id;
  const records=[
   {org:organizations[0].id,role:'owner',access:'owner',reports_to:null},
   {org:organizations[0].id,role:'manager',access:'manager',reports_to:byRole('owner')},
   {org:organizations[0].id,role:'learner',access:'learner',reports_to:byRole('manager')},
   {org:organizations[1].id,role:'outsider',access:'owner',reports_to:null}
  ];
  for(const m of records)record('MEMBERSHIP',await admin.from('organization_memberships').insert({
   organization_id:m.org,user_id:byRole(m.role),display_name:'Nara QA '+m.role,
   role:m.access,reports_to:m.reports_to,active:true
  }));
  for(const org of organizations)record('ACCESS',await admin.rpc('rebuild_organization_access',{p_org:org.id}));
  return {schemaVersion:1,projectRef:QA_REF,runId,createdAt:new Date().toISOString(),roles,organizations};
 }catch(e){
  // Fail closed if a partially created fixture cannot be proven removed.
  const rollback=await cleanupFixture(admin,{roles,organizations});
  if(!rollback.ok)throw Error('QA_PARTIAL_TEARDOWN_UNVERIFIED');
  throw e;
 }
}
/**
 * Independently inspect every ID created by the run after teardown.
 * An API success alone is not evidence that users, organizations or
 * memberships are gone. The caller must never record teardown PASS
 * if any readback fails or returns a lingering record.
 */
export async function verifyFixtureRemoved(admin,manifest){
 const failures=[];
 for(const org of manifest.organizations??[]){
  try{
   const {data,error}=await admin.from('organizations').select('id').eq('id',org.id).maybeSingle();
   if(error||data)failures.push('ORGANIZATION_STILL_PRESENT_OR_UNVERIFIED');
  }catch{failures.push('ORGANIZATION_STILL_PRESENT_OR_UNVERIFIED');}
  try{
   const {count,error}=await admin.from('organization_memberships')
    .select('user_id',{count:'exact',head:true}).eq('organization_id',org.id);
   if(error||count!==0)failures.push('MEMBERSHIP_STILL_PRESENT_OR_UNVERIFIED');
  }catch{failures.push('MEMBERSHIP_STILL_PRESENT_OR_UNVERIFIED');}
 }
 for(const person of manifest.roles??[]){
  try{
   const {data,error}=await admin.auth.admin.getUserById(person.id);
   if(data?.user||error&&error.status!==404)
    failures.push('AUTH_USER_STILL_PRESENT_OR_UNVERIFIED');
  }catch{failures.push('AUTH_USER_STILL_PRESENT_OR_UNVERIFIED');}
  try{
   const {data,error}=await admin.from('profiles').select('id').eq('id',person.id).maybeSingle();
   if(error||data)failures.push('PROFILE_STILL_PRESENT_OR_UNVERIFIED');
  }catch{failures.push('PROFILE_STILL_PRESENT_OR_UNVERIFIED');}
 }
 return {ok:failures.length===0,failures};
}
export async function cleanupFixture(admin,manifest){
 const failures=[];
 for(const org of [...(manifest.organizations??[])].reverse()){
  try{
   const r=await admin.from('organizations').delete().eq('id',org.id).eq('name',org.name);
   if(r.error)throw r.error;
  }catch{failures.push('ORGANIZATION_TEARDOWN_FAILED');}
 }
 for(const person of [...(manifest.roles??[])].reverse()){
  try{
   const r=await admin.auth.admin.deleteUser(person.id);
   if(r.error)throw r.error;
  }catch{failures.push('AUTH_TEARDOWN_FAILED');}
 }
 const check=await verifyFixtureRemoved(admin,manifest);
 return {ok:failures.length===0&&check.ok,failures:[...failures,...check.failures]};
}
