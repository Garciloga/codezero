import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyKeyCheck,keyCheckPreconditions} from '../lib/nara/site-key-check.mjs';

const QA={GARCILOGA_NARA_SITE_BRAIN_ENABLED:'1',VERCEL_ENV:'preview',
  NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'p'.repeat(32),SUPABASE_SECRET_KEY:'s'.repeat(32)};

test('key check classifies statuses without exposing key material',()=>{
  assert.equal(classifyKeyCheck(200).ok,true);
  for(const [status,verdict] of [[401,'INVALID_KEY'],[403,'FORBIDDEN'],[404,'TABLE_MISSING'],[500,'UNEXPECTED']]){
    const r=classifyKeyCheck(status);
    assert.equal(r.ok,false);assert.equal(r.verdict,verdict);
    assert.doesNotMatch(r.detail,/sb_secret|eyJ/);
  }
});
test('key check refuses any environment that is not Garciloga QA',()=>{
  assert.equal(keyCheckPreconditions(QA).ready,true);
  for(const env of [{...QA,NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},
    {...QA,VERCEL_ENV:'production'},{...QA,SUPABASE_SECRET_KEY:''},{...QA,GARCILOGA_NARA_SITE_BRAIN_ENABLED:'0'}]){
    const r=keyCheckPreconditions(env);
    assert.equal(r.ready,false);assert.ok(r.reason);
    assert.doesNotMatch(r.reason,/sss|ppp/);
  }
});
