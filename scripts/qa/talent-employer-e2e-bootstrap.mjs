/**
 * E2E sandbox bootstrap. Creates synthetic QA-only accounts and private Talent cases.
 * Never run on production, never log passwords/cookies, never upload browser state.
 * Requires explicitly approved QA credentials and a matching preview.
 */
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdtemp,writeFile,appendFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createClient} from '@supabase/supabase-js';
import {request as playwrightRequest} from '@playwright/test';
import published from '../../lib/position-curricula/published.json' with {type:'json'};

const env=(key)=>{const v=process.env[key];if(!v)throw Error('BLOCKED: QA fixture variable missing: '+key);return v;};
const qaRef='lfbviwinvgcydgcpfezp';
const qaUrl='https://'+qaRef+'.supabase.co';
const baseURL=env('TALENT_EMPLOYER_QA_BASE_URL');
if(process.env.TALENT_EMPLOYER_E2E_AUTO_FIXTURES!=='1'||process.env.TALENT_EMPLOYER_QA_APPROVED!=='1'||
   env('NEXT_PUBLIC_SUPABASE_URL').replace(/\/$/,'')!==qaUrl||
   env('CODEZERO_SANDBOX_PROJECT_REF')!==qaRef||
   !['sandbox','qa'].includes(env('CODEZERO_ENVIRONMENT'))||
   !/^https:\/\/[a-z0-9-]+\.vercel\.app\/?$/.test(baseURL)||
   !(/^(sb_secret_|eyJ)/.test(env('SUPABASE_SECRET_KEY')))||
   env('TALENT_CONTACT_PEPPER').length<32)
 throw Error('BLOCKED: QA fixture isolation or approval missing');

if(!process.env.GITHUB_ENV)throw Error('QA_GITHUB_ENV_REQUIRED');
const admin=createClient(qaUrl,env('SUPABASE_SECRET_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
const id=randomUUID().slice(0,8),now=Date.now(),expires=new Date(now+90*86400000).toISOString();
const credentials={};
const roles=['owner','company','candidate','outsider'];
for(const role of roles){
 const email='talent-'+role+'-'+id+'@example.invalid';
 const password=randomBytes(24).toString('base64url');
 const created=await admin.auth.admin.createUser({
  email,password,email_confirm:true,user_metadata:{full_name:'QA Talent '+role}
 });
 if(created.error||!created.data.user)throw Error('QA_AUTH_USER_CREATE_FAILED_'+role);
 const userId=created.data.user.id;
 const updated=await admin.from('profiles').upsert({
  id:userId,email,full_name:'QA Talent '+role,role:role==='owner'?'owner':'user',status:'active'
 },{onConflict:'id'});
 if(updated.error)throw Error('QA_PROFILE_CREATE_FAILED_'+role);
 credentials[role]={email,password,userId};
}
const company=await admin.from('organizations').insert({name:'QA Talent B2B '+id,active:true}).select('id').single();
if(company.error||!company.data)throw Error('QA_COMPANY_CREATE_FAILED');
const org=company.data.id;
const member=await admin.from('organization_memberships').insert({
 organization_id:org,user_id:credentials.company.userId,display_name:'QA Buyer',role:'owner',active:true
});
if(member.error)throw Error('QA_BUYER_MEMBERSHIP_FAILED');
const source=await admin.from('talent_network_sources').insert({
 kind:'manual_human',name:'QA Talent direct opt-in '+id,origin:'qa_synthetic_consent',
 legal_basis:'consent',evidence:'Explicit synthetic E2E authorization only',
 owner:credentials.owner.userId,approved:true,approved_by:credentials.outsider.userId,expires_at:expires
}).select('id').single();
if(source.error||!source.data)throw Error('QA_SOURCE_CREATE_FAILED');
const consent=(purpose)=>({purpose,basis:'consent',evidence:'Synthetic QA explicit consent',granted_at:new Date(now).toISOString(),expires_at:expires,withdrawn_at:null});
const emailHash=createHash('sha256').update(env('TALENT_CONTACT_PEPPER')+':'+credentials.candidate.email).digest('hex');
const candidate=await admin.from('talent_network_candidates').insert({
 display_name:'QA Candidate '+id,email_hash:emailHash,skills:['customer_success','communication'],
 source:'manual_human',source_id:source.data.id,consents:['contact','talent_pool','reuse_assessment'].map(consent),
 status:'prospect',passive:false,alumni:false
}).select('id').single();
if(candidate.error||!candidate.data)throw Error('QA_CANDIDATE_CREATE_FAILED');
const role=published[0];
if(!role?.key||!role?.title)throw Error('QA_CATALOG_MISSING');
const billed=await admin.from('talent_employer_requests').insert({
 organization_id:org,requested_by:credentials.company.userId,request_key:randomUUID(),
 fingerprint:createHash('sha256').update('qa-billing:'+id).digest('hex'),
 position_key:role.key,position_title:role.title,service_kind:'both',openings:1,
 requirements:['QA synthetic experience'],competencies:['QA communication'],
 responsibilities:['QA case study'],observable_criteria:['QA human reviewer'],
 status:'approved',quote_terms:'Approved sandbox quote only; Stripe TEST invoice, no live charge',
 quoted_fee_cents:250000,quoted_currency:'MXN',quoted_fee_model:'fixed',
 changed_by:credentials.company.userId
}).select('id').single();
if(billed.error||!billed.data)throw Error('QA_BILLING_CASE_CREATE_FAILED');

const dir=await mkdtemp(join(tmpdir(),'garciloga-talent-qa-'));
const origin=new URL(baseURL).origin;
const headers={Origin:origin};
if(process.env.VERCEL_AUTOMATION_BYPASS_SECRET)
 headers['x-vercel-protection-bypass']=process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const files={};
for(const person of roles){
 const api=await playwrightRequest.newContext({baseURL,extraHTTPHeaders:headers});
 try{
  const response=await api.post('/api/auth/login',{form:{
   email:credentials[person].email,password:credentials[person].password
  }});
  if(!response.ok())throw Error('QA_PREVIEW_LOGIN_FAILED_'+person+':'+response.status());
  const state=await api.storageState();
  if(!state.cookies.length)throw Error('QA_PREVIEW_SESSION_MISSING_'+person);
  const dest=join(dir,person+'.json');
  await writeFile(dest,JSON.stringify(state),{mode:0o600});
  files[person]=dest;
 }finally{await api.dispose();}
}
const variables={
 TALENT_EMPLOYER_E2E_ORG_ID:org,
 TALENT_EMPLOYER_E2E_CANDIDATE_ID:candidate.data.id,
 TALENT_EMPLOYER_E2E_ACCEPTED_BILLING_REQUEST_ID:billed.data.id,
 TALENT_EMPLOYER_E2E_COMPANY_STATE:files.company,
 TALENT_EMPLOYER_E2E_OWNER_STATE:files.owner,
 TALENT_EMPLOYER_E2E_OUTSIDER_STATE:files.outsider,
 TALENT_EMPLOYER_E2E_CANDIDATE_STATE:files.candidate,
 TALENT_EMPLOYER_E2E_BILLING_EMAIL:'talent-billing-'+id+'@example.invalid',
 TALENT_EMPLOYER_E2E_BILLING_LINE1:'Paseo de la Reforma 100',
 TALENT_EMPLOYER_E2E_BILLING_CITY:'Ciudad de Mexico',
 TALENT_EMPLOYER_E2E_BILLING_STATE:'Ciudad de Mexico',
 TALENT_EMPLOYER_E2E_BILLING_POSTAL:'06500'
};
const manifestPath=join(dir,'fixture-manifest.json');
await writeFile(manifestPath,JSON.stringify({
 org,candidateId:candidate.data.id,billingRequestId:billed.data.id,
 states:files,billing:{
  email:variables.TALENT_EMPLOYER_E2E_BILLING_EMAIL,
  line1:variables.TALENT_EMPLOYER_E2E_BILLING_LINE1,
  city:variables.TALENT_EMPLOYER_E2E_BILLING_CITY,
  state:variables.TALENT_EMPLOYER_E2E_BILLING_STATE,
  postal:variables.TALENT_EMPLOYER_E2E_BILLING_POSTAL
 }
}),{mode:0o600});
await appendFile(process.env.GITHUB_ENV,'TALENT_EMPLOYER_E2E_FIXTURES_FILE='+manifestPath+'\n');
console.log('QA fixture prepared: isolated roles, candidate consent, employer case and billing case; synthetic only');
