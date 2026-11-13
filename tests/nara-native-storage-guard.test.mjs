import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedSiteLearningStorage,NARA_QA_SUPABASE_REF}
  from '../lib/nara/site-storage-guard.mjs';

const qaUrl='https://'+NARA_QA_SUPABASE_REF+'.supabase.co';
const base={GARCILOGA_NARA_SITE_BRAIN_ENABLED:'1',
 NEXT_PUBLIC_SUPABASE_URL:qaUrl,VERCEL_ENV:'preview'};

test('explicitly configured Preview may learn only into QA',()=>{
 assert.equal(approvedSiteLearningStorage(base),true);
 assert.equal(approvedSiteLearningStorage({...base,VERCEL_ENV:'development'}),true);
});
test('production is never a learning target in the QA pilot',()=>{
 assert.equal(approvedSiteLearningStorage({...base,VERCEL_ENV:'production'}),false);
 assert.equal(approvedSiteLearningStorage({...base,
   NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}),false);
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
