import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectMetaEnvironment,metaAuthorizationUrl,validOAuthState,validMetaAuthorizationCode,META_SCOPES,META_BUSINESS_CONFIG_ID} from '../lib/nara-copilot/meta-connection.mjs';

const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const callback='https://nara-qa.garciloga.com/api/admin/marketing/copilot/meta/callback';
const key=Buffer.alloc(32,7).toString('base64');
const env={
 NARA_META_OAUTH_ENABLED:'1',NARA_META_APP_ID:'1234567890123456',
 NARA_META_APP_SECRET:'a'.repeat(32),NARA_META_GRAPH_VERSION:'v25.0',
 NARA_META_REDIRECT_URI:callback,NARA_META_TOKEN_KEY:key,
 NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
};
const state='A'.repeat(43);
test('Meta is disabled unless every server-only setting is valid',()=>{
 const none=inspectMetaEnvironment({});
 assert.equal(none.configured,false);
 const ready=inspectMetaEnvironment(env);
 assert.equal(ready.configured,true);
 assert.equal(ready.redirectUri,callback);
 assert.equal(ready.configId,'2686936171777314');
 assert.equal(META_BUSINESS_CONFIG_ID,'2686936171777314');
 assert.ok(!('appSecret' in ready));assert.ok(!('key' in ready));
 for(const [key,value] of Object.entries({
  NARA_META_OAUTH_ENABLED:'0',
  NARA_META_APP_ID:'not-a-number',
  NARA_META_APP_SECRET:'too-short',
  NARA_META_GRAPH_VERSION:'v25.0/../../',
  NARA_META_REDIRECT_URI:'https://evil.example/api/admin/marketing/copilot/meta/callback',
  NARA_META_TOKEN_KEY:'short',
  NARA_META_CONFIG_ID:'not-a-config',
  NEXT_PUBLIC_SUPABASE_URL:'https://wrong.supabase.co',
 })){
  assert.equal(inspectMetaEnvironment({...env,[key]:value}).configured,false,key);
 }
});
test('Nara QA refuses OAuth if Supabase QA project is missing or incorrect',()=>{
 assert.equal(inspectMetaEnvironment({...env,NEXT_PUBLIC_SUPABASE_URL:undefined}).reason,'QA_SUPABASE_NOT_CONFIGURED');
 assert.equal(inspectMetaEnvironment({...env,NEXT_PUBLIC_SUPABASE_URL:'https://wrong.supabase.co'}).reason,'QA_SUPABASE_MISMATCH');
 assert.equal(inspectMetaEnvironment({...env,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co'}).configured,true);
});
test('Meta redirect URI has an explicit domain, no query, port, credentials or fragment',()=>{
 for(const url of [
  'http://garciloga.com/api/admin/marketing/copilot/meta/callback',
  'https://qa.garciloga.com/api/admin/marketing/copilot/meta/callback',
  'https://garciloga.com.evil.example/api/admin/marketing/copilot/meta/callback',
  'https://garciloga.com:8443/api/admin/marketing/copilot/meta/callback',
  'https://garciloga.com/api/admin/marketing/copilot/meta/callback?next=https://evil.example',
  'https://garciloga.com/api/admin/marketing/copilot/meta/callback#state',
  'https://user:pass@garciloga.com/api/admin/marketing/copilot/meta/callback',
  'https://garciloga.com/other/callback'
 ]){
  assert.equal(inspectMetaEnvironment({...env,NARA_META_REDIRECT_URI:url}).configured,false,url);
 }
});
test('Business login URL uses the saved config ID, state and code flow without requesting extra scopes',()=>{
 const authorization=metaAuthorizationUrl({appId:env.NARA_META_APP_ID,apiVersion:'v25.0',redirectUri:callback,state});
 const url=new URL(authorization);
 assert.equal(url.hostname,'www.facebook.com');
 assert.equal(url.pathname,'/v25.0/dialog/oauth');
 assert.equal(url.searchParams.get('redirect_uri'),callback);
 assert.equal(url.searchParams.get('state'),state);
 assert.equal(url.searchParams.get('response_type'),'code');
 assert.equal(url.searchParams.get('config_id'),META_BUSINESS_CONFIG_ID);
 assert.equal(url.searchParams.get('override_default_response_type'),'true');
 assert.equal(url.searchParams.has('scope'),false);
 assert.deepEqual(META_SCOPES,['pages_show_list','pages_read_engagement','pages_manage_posts','instagram_basic','instagram_content_publish','business_management']);
 const alt=metaAuthorizationUrl({appId:env.NARA_META_APP_ID,apiVersion:'v25.0',redirectUri:callback,state,configId:'1234567890123456'});
 assert.equal(new URL(alt).searchParams.get('config_id'),'1234567890123456');
 assert.throws(()=>metaAuthorizationUrl({appId:env.NARA_META_APP_ID,apiVersion:'v25.0',redirectUri:callback,state,configId:'invalid'}));
 assert.ok(!authorization.includes(env.NARA_META_APP_SECRET));
 assert.equal(META_SCOPES.includes('ads_management'),false);
 assert.equal(META_SCOPES.includes('pages_messaging'),false);
 assert.equal(META_SCOPES.includes('ads_read'),false);
 for(const bad of ['https://evil.example/callback','https://garciloga.com@evil.example/api/admin/marketing/copilot/meta/callback']){
   assert.throws(()=>metaAuthorizationUrl({appId:env.NARA_META_APP_ID,apiVersion:'v25.0',redirectUri:bad,state}));
 }
});
test('Invalid state/code cannot pass callback validation',()=>{
 for(const invalid of ['',null,'A'.repeat(42),'A'.repeat(44),'B'.repeat(42)+'+'])
  assert.equal(validOAuthState(invalid),false);
 assert.equal(validOAuthState(state),true);
 for(const invalid of [null,'', 'short','a'.repeat(2049),'abc?&token=secret'])
  assert.equal(validMetaAuthorizationCode(invalid),false);
 assert.equal(validMetaAuthorizationCode('AQB'.repeat(10)),true);
});
test('OAuth start has owner and CSRF gates, bounded server-side persistence',()=>{
 const src=text('app/api/admin/marketing/copilot/meta/start/route.ts');
 for(const value of [
  'isTrustedBrowserRequest(req)','getServerUser()','requireOwner(user.id)',
  'supportSession()','consumeRateLimit(','newMetaState()','META_OAUTH_TTL_MS',
  "from('nara_social_oauth_attempts')",'.insert({','OAUTH_STATE_STORE_UNAVAILABLE','return new Response(page'
 ])assert.ok(src.includes(value),value);
 assert.ok(src.indexOf('requireOwner(user.id)')<src.indexOf("from('nara_social_oauth_attempts')"));
 for(const invariant of [
   "parsed.hostname!=='www.facebook.com'",
   "parsed.pathname!=='/'+config.apiVersion+'/dialog/oauth'",
   "referrerpolicy=\"no-referrer\"",
   "Content-Security-Policy",
   "frame-ancestors 'none'",
   "Referrer-Policy",
   "X-Content-Type-Options",
   'Continuar con Facebook',
   'new Response(page,{status:200'
 ])assert.ok(src.includes(invariant),'handoff invariant '+invariant);
 assert.doesNotMatch(src,/Response\\.redirect\\(prepareMetaUrl/);
 assert.ok(src.indexOf("from('nara_social_oauth_attempts')")<src.indexOf('prepareMetaUrl(config,value)'));

});
test('Callback binds challenge to actor, status and expiry before token exchange',()=>{
 const src=text('app/api/admin/marketing/copilot/meta/callback/route.ts');
 for(const value of [
  'validOAuthState(state)','metaStateHash(state)','requireOwner(user.id)',
  "from('nara_social_oauth_attempts')",".eq('actor_user_id',user.id)",
  ".eq('status','pending')",'.gt(\'expires_at\',new Date().toISOString())',
  "status:'pending_page_selection'",'sealMetaToken(','fetchMetaUserToken(',
  "from('nara_social_connections')", "status:'failed'"
 ])assert.ok(src.includes(value),value);
 assert.ok(src.indexOf('.select(\'id\').maybeSingle()')<src.indexOf('fetchMetaUserToken('));
 assert.doesNotMatch(src,/console\.(?:log|error)|localStorage|sessionStorage|Response\.json\(\{token/);
});
test('Meta service uses authenticated encryption, does not log secrets or schedule posts',()=>{
 const src=text('lib/nara-copilot/meta-oauth-server.ts');
 for(const value of ["import 'server-only'","createCipheriv('aes-256-gcm'",'cipher.setAAD(','randomBytes(32)','randomBytes(12)','redirectUri','NARA_META_TOKEN_KEY'])
   assert.ok(src.includes(value),value);
 assert.doesNotMatch(src,/console\.(?:log|warn|error)|NARA_META_APP_SECRET.*NEXT_PUBLIC|POST.*publish/);
 const ui=text('app/admin/marketing/copilot/page.tsx');
 assert.match(ui,/disabled=\{!meta\.configured\|\|metaConnectionStatus==='STORAGE_UNAVAILABLE'\}/);
 assert.match(ui,/pendiente|pending_page_selection/i);
});
test('Schema candidate revokes browser access and is not an applied migration',()=>{
 const src=text('docs/nara-copilot/META_OAUTH_SCHEMA_CANDIDATE.sql');
 assert.match(src,/NOT A SUPABASE MIGRATION/);
 for(const table of ['nara_social_oauth_attempts','nara_social_connections']){
  assert.match(src,new RegExp('create table if not exists public\\.'+table));
  assert.match(src,new RegExp('alter table public\\.'+table+' enable row level security'));
  assert.match(src,new RegExp('revoke all on table public\\.'+table+' from public,anon,authenticated'));
 }
 assert.ok(!src.includes('to authenticated using'));
});
