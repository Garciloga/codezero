import test from 'node:test';
import assert from 'node:assert/strict';
import {networkEnvironmentEnabled} from '../lib/talent/network/policy.ts';
import {commercialPreviewEnabled} from '../lib/talent/commercial/policy.ts';
import {buildSync} from 'esbuild';
// Bundle the existing Next/TypeScript module so its extensionless educational
// imports resolve just as they do in the application build.
const bundled=buildSync({entryPoints:[new URL('../lib/talent/development/model.ts',import.meta.url).pathname],bundle:true,write:false,platform:'node',format:'esm',packages:'external'}).outputFiles[0].text;
const {developmentEnvironmentEnabled,developmentEnabled}=await import('data:text/javascript;base64,'+Buffer.from(bundled).toString('base64'));
const enabled={NODE_ENV:'production',VERCEL_ENV:'production',TALENT_ENABLED:'1',TALENT_PRODUCTION_ENABLED:'1',TALENT_INTEGRATION_ENABLED:'1',TALENT_INTEGRATION_SCHEMA_APPROVED:'1.2.0',TALENT_LIVE_SCHEMA_APPROVED:'1.0.0',TALENT_NETWORK_ENABLED:'1',TALENT_COMMERCIAL_PREVIEW:'1',TALENT_POSTHIRE_ENABLED:'1'};
test('production modules require explicit integration and adopted live schema',()=>{
 for(const gate of [networkEnvironmentEnabled,commercialPreviewEnabled,developmentEnvironmentEnabled]){
  assert.equal(gate(enabled),true);
  for(const key of ['TALENT_PRODUCTION_ENABLED','TALENT_INTEGRATION_ENABLED','TALENT_INTEGRATION_SCHEMA_APPROVED','TALENT_LIVE_SCHEMA_APPROVED','TALENT_ENABLED']){
   assert.equal(gate({...enabled,[key]:undefined}),false,key);
  }
 }
});
test('global core and integration kill switches remain effective',()=>{
 for(const gate of [networkEnvironmentEnabled,commercialPreviewEnabled,developmentEnvironmentEnabled]){
  for(const disabled of ['talent.core','talent.integration'])assert.equal(gate({...enabled,TALENT_FLAGS_DISABLED:disabled}),false);
 }
 assert.equal(networkEnvironmentEnabled({...enabled,TALENT_FLAGS_DISABLED:'talent.network'}),false);
 assert.equal(developmentEnvironmentEnabled({...enabled,TALENT_FLAGS_DISABLED:'talent.outcomes'}),false);
});
test('posthire production adoption never enables a tenant automatically',()=>{
 assert.equal(developmentEnabled(enabled,[]),false);
 assert.equal(developmentEnabled(enabled,[{flag:'talent.core',enabled:true}]),false);
 assert.equal(developmentEnabled(enabled,[{flag:'talent.core',enabled:true},{flag:'talent.outcomes',enabled:true}]),true);
 assert.equal(developmentEnabled(enabled,[{flag:'talent.core',enabled:true},{flag:'talent.outcomes',enabled:false}]),false);
});
