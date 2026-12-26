/** Real Auth/cookies → local Next → existing garciloga-qa RPCs.
 * Opt-in only. No migration, deployment, account creation, email or certification.
 * --run creates three synthetic personal attempts and preserves their audit trail.
 * The organization check confirms distinct existing QA memberships; it does not
 * certify the uninstalled corporate laboratory or transactional revocation.
 */
import {createClient} from '@supabase/supabase-js';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {treeCopy} from '../app/components/detroid/experience/tree-copy.ts';
import {comparisonCopy} from '../app/components/detroid/experience/comparison-copy.ts';
const required=['SUPABASE_SECRET_KEY','PRISMA_QA_OWNER_EMAIL','PRISMA_QA_OWNER_PASSWORD','PRISMA_QA_OTHER_EMAIL','PRISMA_QA_OTHER_PASSWORD','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
const missing=required.filter(key=>!process.env[key]);
const args=process.argv.slice(2),run=args.includes('--run');
if(missing.length){console.log(JSON.stringify({status:'BLOCKED',missing,executed:false}));process.exit(2);}
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
if(new URL(url).origin!=='https://lfbviwinvgcydgcpfezp.supabase.co')throw Error('QA_PROJECT_REQUIRED');
if(!run){console.log(JSON.stringify({status:'READY_FOR_AUTHENTICATED_QA',executed:false,project:'garciloga-qa'}));process.exit(0);}
const base=new URL(process.env.PRISMA_QA_APP_URL??'http://127.0.0.1:3217');
if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname))throw Error('LOOPBACK_NEXT_REQUIRED');
const artifacts=await mkdtemp(join(tmpdir(),'prisma-authenticated-')),clients=[];
let browser,stage='auth',checks=0;
const check=(condition,label)=>{if(!condition)throw Error(label);checks++;};
const users=[];
try{
 for(const prefix of ['OWNER','OTHER']){
  const client=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});clients.push(client);
  const credentials={email:process.env['PRISMA_QA_'+prefix+'_EMAIL'],password:process.env['PRISMA_QA_'+prefix+'_PASSWORD']};
  const auth=await client.auth.signInWithPassword(credentials);check(!auth.error&&!!auth.data.user,'REAL_AUTH_FAILED');
  const id=auth.data.user.id;
  const profile=await client.from('profiles').select('id,status').eq('id',id).single();check(!profile.error&&profile.data?.status==='active','ACTIVE_QA_PROFILE_REQUIRED');
  const memberships=await client.from('organization_memberships').select('organization_id').eq('user_id',id).eq('active',true);
  check(!memberships.error&&memberships.data?.length>0,'EXISTING_QA_MEMBERSHIP_REQUIRED');
  const locale=['es','en','pt','fr'].includes(auth.data.user.user_metadata?.locale)?auth.data.user.user_metadata.locale:'es';
  users.push({id,credentials,locale,organizations:new Set(memberships.data.map(m=>m.organization_id))});
 }
 check(users[0].id!==users[1].id,'DISTINCT_QA_USERS_REQUIRED');
 check(![...users[0].organizations].some(id=>users[1].organizations.has(id)),'DISTINCT_NONOVERLAPPING_COMPANIES_REQUIRED');
 stage='next-login';browser=await chromium.launch({headless:true,executablePath:process.env.DETROID_CHROMIUM??'/usr/bin/chromium'});
 const contexts=[];
 for(const user of users){
  const context=await browser.newContext();contexts.push(context);
  const login=await context.request.post(new URL('/api/auth/login',base).href,{form:user.credentials,headers:{Origin:base.origin}});
  check(login.status()===200,'NEXT_LOGIN_FAILED');
  check((await context.request.get(new URL('/api/detroid?view=attempts',base).href)).status()===200,'SESSION_ATTEMPT_INDEX_FAILED');
 }
 const write=async(context,body)=>{
  const response=await context.request.post(new URL('/api/detroid',base).href,{data:body,headers:{Origin:base.origin}});
  check(response.ok(),'AUTHORIZED_WRITE_FAILED');return response.json();
 };
 const create=async(context,alternative=false)=>{
  const id='prisma-qa-'+randomUUID();let row=await write(context,{action:'start',id,company:'Prisma QA sintética'});
  for(const [node,choice] of [['request','promise'],['commitment','check'],['review',alternative?'maintain':'recover']]){
   row=await write(context,{action:'submit',id,revision:row.revision,command:{requestId:id+'_'+node,node,choice,reason:'PRISMA_QA_REASON: contrasté hechos y alternativas antes de decidir.',confidence:70,assistance:'independent'}});
  }
  return id;
 };
 stage='persisted-decisions';const left=await create(contexts[0]),right=await create(contexts[0],true);await create(contexts[1]);
 stage='browser-experience';const page=await contexts[0].newPage();
 await page.goto(new URL('/detroid/experiencia?'+new URLSearchParams({attempt:left,compare:right}),base).href);
 await expect(page.getByRole('heading',{name:treeCopy[users[0].locale].title,exact:true})).toBeVisible();checks++;
 const comparison=page.getByRole('heading',{name:comparisonCopy[users[0].locale].title,exact:true}).locator('..').locator('..');
 await expect(comparison).toBeVisible();check(!(await comparison.textContent()).includes('PRISMA_QA_REASON'),'COMPARISON_REASON_LEAK');
 check((await page.locator('a[href="/pasaporte"]').count())===1,'PASSPORT_LINK_MISSING');
 await page.screenshot({path:join(artifacts,'own-experience.png'),fullPage:true});
 stage='cross-owner-and-company-denial';
 const foreign=await contexts[1].request.get(new URL('/api/detroid?'+new URLSearchParams({id:left,view:'journey'}),base).href);check(foreign.status()===404,'FOREIGN_ATTEMPT_EXPOSED');
 const foreignPage=await contexts[1].request.get(new URL('/detroid/experiencia?attempt='+left,base).href);const body=await foreignPage.text();
 check((foreignPage.status()===404||body.includes('NEXT_HTTP_ERROR_FALLBACK;404'))&&!body.includes('PRISMA_QA_REASON'),'FOREIGN_PAGE_EXPOSED');
 await contexts[0].clearCookies();check((await contexts[0].request.get(new URL('/api/detroid?view=attempts',base).href)).status()===401,'COOKIE_REMOVAL_NOT_ENFORCED');
 const report={status:'PASS',checks,project:'garciloga-qa',artifacts,realAuth:true,realNext:true,remotePersonalRpc:true,nonoverlappingQaCompanies:true,corporateLabCertified:false,revocationRaceTested:false,remoteMigrations:false,syntheticAttemptCount:3};
 await writeFile(join(artifacts,'summary.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}catch{
 const report={status:'FAIL',stage,checks,artifacts,credentialsRedacted:true};await writeFile(join(artifacts,'summary.json'),JSON.stringify(report,null,2)+'\n');console.error(JSON.stringify(report));process.exitCode=1;
}finally{await browser?.close();for(const client of clients)await client.auth.signOut({scope:'local'});}
