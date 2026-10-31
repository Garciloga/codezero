#!/usr/bin/env node
/**
 * Offline-by-default provisioner for isolated QA, NOT a privileged product user.
 * Uses a Supabase service-role key from a private runner, never browser-side.
 * Does not emit account emails, passwords, tokens or connection strings.
 */
import {mkdirSync,lstatSync,readFileSync,writeFileSync,realpathSync,unlinkSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import {QA_REF,QA_URL,QA_ROLES,verifyQATarget,makeRunId,provisionFixture,cleanupFixture,validateManifest} from '../lib/qa-master/provision.mjs';
const commands=process.argv.slice(2);
if(commands.length!==1||!['--plan','--create','--teardown'].includes(commands[0])){
 console.error('Use --plan, --create or --teardown. All live actions require explicit QA-only credentials.');
 process.exit(2);
}
if(commands[0]==='--plan'){
 console.log('Nara QA: 4 isolated Auth users; organizations A+B; roles learner/manager/platform-owner/outsider; production untouched.');
 process.exit(0);
}
const env=process.env;
try{verifyQATarget(env.GARCILOGA_QA_SUPABASE_URL,env.GARCILOGA_QA_PROJECT_REF,env.GARCILOGA_QA_SETUP_ALLOW);}
catch{console.error('BLOCKED QA_ONLY_TARGET_REQUIRED');process.exit(2);}
if(!env.GARCILOGA_QA_SERVICE_ROLE_KEY){
 console.error('BLOCKED QA_SERVICE_ROLE_SECRET_UNAVAILABLE');process.exit(2);
}
const dir=env.GARCILOGA_QA_PRIVATE_DIR,repo=fileURLToPath(new URL('../',import.meta.url));
if(!dir||!isAbsolute(dir)){console.error('BLOCKED PRIVATE_DIRECTORY_REQUIRED');process.exit(2);}
const rel=relative(resolve(repo),resolve(dir));
if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..')){
 console.error('BLOCKED PRIVATE_DIRECTORY_MUST_BE_OUTSIDE_REPO');process.exit(2);
}
try{
 mkdirSync(dir,{recursive:true,mode:0o700});
 const stats=lstatSync(dir);
 if(!stats.isDirectory()||stats.isSymbolicLink()||
    (process.platform!=='win32'&&(stats.mode&0o077)!==0))throw Error('INSECURE_PRIVATE_DIRECTORY');
 if(realpathSync(dir)!==resolve(dir))throw Error('SYMLINK_PATH_UNVERIFIED');
}catch{
 console.error('BLOCKED PRIVATE_DIRECTORY_UNSAFE');process.exit(2);
}
const admin=createClient(QA_URL,env.GARCILOGA_QA_SERVICE_ROLE_KEY,{
 auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
function manifestPath(id){
 if(!/^\d{8}-[0-9a-f]{10}$/.test(id??''))throw Error('INVALID_RUN_ID');
 return join(dir,'nara-qa-'+id+'.json');
}
if(commands[0]==='--create'){
 const runId=makeRunId();
 let manifest;
 try{
  manifest=await provisionFixture(admin,{runId});
  validateManifest(manifest);
  writeFileSync(manifestPath(runId),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
  console.log('PASS QA_FIXTURE_CREATED · '+QA_ROLES.length+' isolated identities · 2 organizations · run '+runId);
  console.log('PRIVATE manifest saved outside repository. No users or passwords printed.');
 }catch{
  if(manifest)await cleanupFixture(admin,manifest);
  console.error('BLOCKED QA_FIXTURE_SETUP_FAILED · inspect private runner diagnostics, no production impact');
  process.exitCode=2;
 }
}else{
 const runId=env.GARCILOGA_QA_RUN_ID;
 let manifest;
 try{
  const file=manifestPath(runId);
  const stats=lstatSync(file);
  if(!stats.isFile()||stats.isSymbolicLink()||
     (process.platform!=='win32'&&(stats.mode&0o077)!==0))throw Error('INSECURE_MANIFEST');
  manifest=JSON.parse(readFileSync(file,'utf8'));
  validateManifest(manifest);
  if(manifest.runId!==runId)throw Error('RUN_ID_MISMATCH');
  // Verify the current remote identity before deleting anything.
  for(const role of manifest.roles){
   const r=await admin.auth.admin.getUserById(role.id);
   if(r.error||r.data?.user?.email!==role.email)throw Error('REMOTE_AUTH_MISMATCH');
  }
  for(const org of manifest.organizations){
   const r=await admin.from('organizations').select('id,name').eq('id',org.id).single();
   if(r.error||r.data?.name!==org.name)throw Error('REMOTE_ORG_MISMATCH');
  }
  const result=await cleanupFixture(admin,manifest);
  if(!result.ok)throw Error('QA_CLEANUP_INCOMPLETE');
  for(const role of manifest.roles){
   const filePath=join(dir,'nara-qa-'+runId+'-'+role.role+'.json');
   try{
    const st=lstatSync(filePath);
    if(!st.isFile()||st.isSymbolicLink())throw Error('QA_SESSION_FILE_UNSAFE');
    unlinkSync(filePath);
   }catch(error){if(error?.code!=='ENOENT')throw error;}
  }
  // Keep only a minimal evidence receipt, never old passwords or session cookies.
  writeFileSync(join(dir,'nara-qa-'+runId+'-cleanup.json'),
   JSON.stringify({schemaVersion:1,runId,projectRef:QA_REF,identitiesRemoved:manifest.roles.length,
    organizationsRemoved:manifest.organizations.length,completedAt:new Date().toISOString()},null,2)+'\n',
   {mode:0o600,flag:'wx'});
  unlinkSync(manifestPath(runId));
  console.log('PASS QA_FIXTURE_REMOVED · run '+runId+'. Secret manifest and captured sessions deleted; sanitized receipt retained.');
 }catch{
  console.error('BLOCKED QA_FIXTURE_TEARDOWN_NEEDS_REVIEW');process.exitCode=2;
 }
}
