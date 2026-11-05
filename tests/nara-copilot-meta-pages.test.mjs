import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectMetaPages,validateSelectedAssets,META_REQUIRED_SCOPES} from '../lib/nara-copilot/meta-pages.mjs';

const src=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const ID='642226079584431',IG='17900000000000000',ACCESS='EAATestPageToken123456';
const page={id:ID,name:'Garciloga',tasks:['CREATE_CONTENT'],access_token:ACCESS,instagram_business_account:{id:IG}};
const accounts={data:[page]};
const allowed={data:[...new Set([...META_REQUIRED_SCOPES.facebook,...META_REQUIRED_SCOPES.instagram])].map(permission=>({permission,status:'granted'}))};

test('Meta pages require granted scopes, page publishing task and linked professional Instagram',()=>{
 const result=inspectMetaPages(accounts,allowed);
 assert.equal(result.pages.length,1);
 assert.equal(result.pages[0].facebookReady,true);
 assert.equal(result.pages[0].instagramReady,true);
 assert.deepEqual(result.pages[0].needsFacebookScopes,[]);
 assert.equal(result.pages[0].instagramId,IG);
 assert.equal(result.truncated,false);
 assert.equal(JSON.stringify(result.pages).includes(ACCESS),false);
 assert.equal(result.secretTokens.get(ID),ACCESS);
});
test('Missing or denied grants do not imply publisher authority',()=>{
 const denied={data:allowed.data.map(x=>x.permission==='instagram_content_publish'?{...x,status:'declined'}:x)};
 const pages=inspectMetaPages(accounts,denied).pages;
 assert.equal(pages[0].facebookReady,true);
 assert.equal(pages[0].instagramReady,false);
 assert.deepEqual(pages[0].needsInstagramScopes,['instagram_content_publish']);
 const noTask=inspectMetaPages({data:[{...page,tasks:['ANALYZE']}]},allowed).pages[0];
 assert.equal(noTask.facebookReady,false);
 assert.equal(noTask.instagramReady,false);
 const noIg=inspectMetaPages({data:[{...page,instagram_business_account:undefined}]},allowed).pages[0];
 assert.equal(noIg.instagramReady,false);
});
test('Untrusted pages, missing tokens and pagination are handled without broadening access',()=>{
 const invalid={data:[
  {...page,id:'../123'},
  {...page,id:'1',name:'fake'},
  {...page,access_token:''},
  {...page,id:'1234567890',name:'  Garciloga  '},
 ]};
 const result=inspectMetaPages(invalid,allowed);
 assert.equal(result.pages.length,2);
 assert.equal(result.pages[0].facebookReady,false);
 assert.equal(result.pages[1].name,'Garciloga');
 assert.equal(inspectMetaPages({data:[page],paging:{next:'https://graph.facebook.com/next'}},allowed).truncated,true);
 assert.deepEqual(inspectMetaPages({},allowed).pages,[]);
 assert.deepEqual(inspectMetaPages(accounts,{}).pages[0].needsFacebookScopes,
  ['pages_show_list','pages_read_engagement','pages_manage_posts']);
});
test('Selection must match a currently authorized provider page with explicit channel consent',()=>{
 const result=inspectMetaPages(accounts,allowed);
 assert.equal(validateSelectedAssets(result,ID,['facebook','instagram']).ok,true);
 for(const [id,networks] of [
  ['9999999999',['facebook']],
  [ID,['facebook','facebook']],
  [ID,[]],
  [ID,['tiktok']],
  ['garciloga',['facebook']],
 ]){
  assert.equal(validateSelectedAssets(result,id,networks).ok,false);
 }
 assert.equal(validateSelectedAssets(inspectMetaPages(accounts,{data:[]}),ID,['facebook']).ok,false);
 assert.equal(validateSelectedAssets(inspectMetaPages({data:[{...page,access_token:''}]},allowed),ID,['facebook']).ok,false);
});
test('Discovery API uses owner auth and does not expose raw provider tokens',()=>{
 const route=src('app/api/admin/marketing/copilot/meta/pages/route.ts');
 for(const needle of ['getServerUser()','requireOwner(user.id)','supportSession()','consumeRateLimit(','getVerifiedMetaCatalog(user.id,req.url)','catalog.pages','canPublish:false']){
  assert.ok(route.includes(needle),needle);
 }
 assert.doesNotMatch(route,/secretTokens|access_token|token_ciphertext|page_token_ciphertext|console\./);
 const server=src('lib/nara-copilot/meta-pages-server.ts');
 assert.match(server,/import 'server-only'/);
 assert.match(server,/Authorization:'Bearer '\+token/);
 assert.match(server,/redirect:'error'/);
 assert.match(server,/META_TOKEN_EXPIRED_OR_UNVERIFIED/);
 assert.match(server,/endpoint:'me\/accounts'\|'me\/permissions'/);
 assert.doesNotMatch(server,/console\./);
});
test('Selection endpoint re-reads verified page and accepts no browser-provided token',()=>{
 const route=src('app/api/admin/marketing/copilot/meta/select/route.ts');
 for(const needle of ['isTrustedBrowserRequest(req)','requireOwner(user.id)','boundedJson(req,1024)','getVerifiedMetaCatalog(user.id,req.url)','validateSelectedAssets(catalog,input.pageId,input.networks)','sealMetaToken(choice.token,user.id,config)','permissions_verified_at',"status:'pending_publish_review'",'canPublish:false']){
  assert.ok(route.includes(needle),needle);
 }
 assert.ok(route.indexOf('getVerifiedMetaCatalog')<route.indexOf('sealMetaToken'));
 assert.doesNotMatch(route,/console\.(log|error)|sessionStorage|localStorage/);
});
test('Disconnect clears both encrypted tokens and never claims to revoke Meta app access',()=>{
 const route=src('app/api/admin/marketing/copilot/meta/revoke/route.ts');
 for(const needle of ['isTrustedBrowserRequest(req)','requireOwner(user.id)','supportSession()','token_ciphertext:null','page_token_ciphertext:null','status:\'revoked\'','DISCONNECT_NOT_VERIFIED','revocar también la autorización en Meta']){
  assert.ok(route.includes(needle),needle);
 }
 assert.doesNotMatch(route,/fetch\s*\(|graph\.facebook\.com|console\./);
});
test('Schema candidate denies browser access and stores explicit selected assets',()=>{
 const sql=src('docs/nara-copilot/META_OAUTH_SCHEMA_CANDIDATE.sql');
 for(const str of ['selected_page_id','selected_page_name','selected_ig_id','selected_networks','page_token_ciphertext','permissions_verified_at','pending_publish_review','nara_social_connections_revoked_clear_check']){
  assert.ok(sql.includes(str),str);
 }
 for(const table of ['nara_social_connections','nara_social_oauth_attempts']){
  assert.ok(sql.includes('alter table public.'+table+' enable row level security'));
  assert.ok(sql.includes('revoke all on table public.'+table+' from public,anon,authenticated'));
 }
 assert.ok(sql.includes('NOT A SUPABASE MIGRATION'));
});
