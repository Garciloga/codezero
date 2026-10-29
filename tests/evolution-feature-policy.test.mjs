import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {evolutionFeatureEnabled,evolutionFutureDisabled}=loadTs('lib/roadmap-foundations/evolution-feature-policy.ts');
const sandbox=()=>({
 CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',
 CODEZERO_SANDBOX_PROJECT_REF:'local',NEXT_PUBLIC_SUPABASE_URL:'http://localhost:54321',
 VERCEL_ENV:'preview',GARCILOGA_EVOLUTION_SKILLPROOF:'1',
 GARCILOGA_EVOLUTION_CAREER_GPS:'1',GARCILOGA_EVOLUTION_IMPORT_PREVIEW:'1',
});
test('sandbox exact origin and explicit per-front flag required',()=>{
 const env=sandbox();
 for(const front of ['F1','F2','F4'])assert.equal(evolutionFeatureEnabled(front,env),true);
 for(const front of ['F3','F5','F6'])assert.equal(evolutionFeatureEnabled(front,env),false);
 assert.equal(evolutionFutureDisabled('F6'),true);
});
test('production and wrong database always disabled even with all flags enabled',()=>{
 for(const change of [
  {VERCEL_ENV:'production'},{CODEZERO_ENVIRONMENT:'production'},
  {CODEZERO_WORKSPACE_SANDBOX:'0'},{NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},
  {CODEZERO_SANDBOX_PROJECT_REF:'wrong'},{NEXT_PUBLIC_SUPABASE_URL:'https://attacker.example'},
 ]){
  const env={...sandbox(),...change};
  for(const front of ['F1','F2','F3','F4','F5','F6'])assert.equal(evolutionFeatureEnabled(front,env),false);
 }
});
test('missing opt-in does not implicitly enable sister modules',()=>{
 const env=sandbox();
 delete env.GARCILOGA_EVOLUTION_IMPORT_PREVIEW;
 assert.equal(evolutionFeatureEnabled('F4',env),false);
 assert.equal(evolutionFeatureEnabled('F1',env),true);
 env.GARCILOGA_EVOLUTION_CAREER_GPS='0';
 assert.equal(evolutionFeatureEnabled('F2',env),false);
});
