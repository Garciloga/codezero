import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedSiteLearningStorage,NARA_QA_SUPABASE_REF,NARA_PRODUCTION_SUPABASE_REF}
  from '../lib/nara/site-storage-guard.mjs';

const qaUrl='https://'+NARA_QA_SUPABASE_REF+'.supabase.co';
const base={GARCILOGA_NARA_SITE_BRAIN_ENABLED:'1',
 NEXT_PUBLIC_SUPABASE_URL:qaUrl,VERCEL_ENV:'preview',
 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+'a'.repeat(30),
 SUPABASE_SECRET_KEY:'sb_secret_'+'b'.repeat(30)};

test('explicitly configured Preview may learn only into QA',()=>{
 assert.equal(approvedSiteLearningStorage(base),true);
 assert.equal(approvedSiteLearningStorage({...base,VERCEL_ENV:'development'}),true);
});
const prodUrl='https://'+NARA_PRODUCTION_SUPABASE_REF+'.supabase.co';
const prod={...base,VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:prodUrl,GARCILOGA_NARA_SITE_BRAIN_PRODUCTION:'1'};
test('production learns only into the production project with its explicit approval',()=>{
 assert.equal(approvedSiteLearningStorage(prod),true);
 // Without the separate production approval, production stays closed.
 assert.equal(approvedSiteLearningStorage({...prod,GARCILOGA_NARA_SITE_BRAIN_PRODUCTION:undefined}),false);
 assert.equal(approvedSiteLearningStorage({...prod,GARCILOGA_NARA_SITE_BRAIN_PRODUCTION:'true'}),false);
 // Production never writes to QA, and Previews never write to production.
 assert.equal(approvedSiteLearningStorage({...prod,NEXT_PUBLIC_SUPABASE_URL:qaUrl}),false);
 assert.equal(approvedSiteLearningStorage({...base,VERCEL_ENV:'production'}),false);
 assert.equal(approvedSiteLearningStorage({...base,NEXT_PUBLIC_SUPABASE_URL:prodUrl}),false);
 assert.equal(approvedSiteLearningStorage({...base,NEXT_PUBLIC_SUPABASE_URL:prodUrl,GARCILOGA_NARA_SITE_BRAIN_PRODUCTION:'1'}),false);
 // Substituted production hosts fail closed too.
 assert.equal(approvedSiteLearningStorage({...prod,NEXT_PUBLIC_SUPABASE_URL:prodUrl+'.evil.example'}),false);
 assert.equal(approvedSiteLearningStorage({...prod,GARCILOGA_NARA_SITE_BRAIN_ENABLED:'0'}),false);
});
test('feature flag, domain substitutions and invalid URLs fail closed',()=>{
 assert.equal(approvedSiteLearningStorage({...base,
   GARCILOGA_NARA_SITE_BRAIN_ENABLED:'0'}),false);
 assert.equal(approvedSiteLearningStorage({...base,
   NEXT_PUBLIC_SUPABASE_URL:'https://'+NARA_QA_SUPABASE_REF+'.supabase.co.evil.example'}),false);
 assert.equal(approvedSiteLearningStorage({...base,
   NEXT_PUBLIC_SUPABASE_URL:'http://'+NARA_QA_SUPABASE_REF+'.supabase.co'}),false);
 assert.equal(approvedSiteLearningStorage({...base,
   NEXT_PUBLIC_SUPABASE_URL:'https://user:pass@'+NARA_QA_SUPABASE_REF+'.supabase.co'}),false);
 assert.equal(approvedSiteLearningStorage({...base,
   NEXT_PUBLIC_SUPABASE_URL:'https://'+NARA_QA_SUPABASE_REF+'.supabase.co/stolen'}),false);
 assert.equal(approvedSiteLearningStorage({}),false);
});

test('missing or incomplete QA credentials cannot approve writes',()=>{
 for(const field of ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY']){
   assert.equal(approvedSiteLearningStorage({...base,[field]:''}),false,field);
   assert.equal(approvedSiteLearningStorage({...base,[field]:'short'}),false,field);
   assert.equal(approvedSiteLearningStorage({...base,[field]:undefined}),false,field);
 }
});
