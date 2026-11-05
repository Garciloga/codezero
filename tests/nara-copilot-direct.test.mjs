import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessDirectDraft,DIRECT_NETWORKS} from '../lib/nara-copilot/direct-publishing.mjs';

const NOW=Date.parse('2026-11-04T21:00:00-06:00');
const draft={network:'linkedin',caption:'Una mejor decisión comienza con mejores habilidades. #Garciloga',mediaUrl:'',scheduledAt:'2026-11-07T14:30:00-06:00'};
const src=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('supported networks are explicit, with no external publisher turned on',()=>{
 assert.deepEqual(Object.keys(DIRECT_NETWORKS).sort(),['facebook','instagram','linkedin','tiktok']);
 for(const network of Object.keys(DIRECT_NETWORKS)){
  const v=assessDirectDraft({...draft,network,mediaUrl:network==='instagram'||network==='tiktok'?'https://garciloga.com/api/marketing/media/mapa-de-decisiones-instagram.png':''},NOW);
  assert.equal(v.validDraft,true,network);
  assert.equal(v.canPublish,false);assert.equal(v.persisted,false);assert.equal(v.published,false);
  assert.equal(v.status,'PENDING_OFFICIAL_OAUTH');
  assert.ok(v.permission?.length>8);
 }
});
test('wrong network, blank or oversized copy and secret-like content fail closed',()=>{
 for(const [input,issue] of [
  [{...draft,network:'whatsapp'},'INVALID_NETWORK'],
  [{...draft,caption:''},'INVALID_CAPTION'],
  [{...draft,caption:'x'.repeat(2201)},'INVALID_CAPTION'],
  [{...draft,caption:'Bearer: secretabc123'},'SENSITIVE_CONTENT'],
  [{...draft,caption:'access_token=verysecretvalue123'},'SENSITIVE_CONTENT'],
  [null,'INVALID_NETWORK'],
 ]){
  const v=assessDirectDraft(input,NOW);
  assert.equal(v.validDraft,false);
  assert.equal(v.canPublish,false);
  assert.ok(v.issues.includes(issue),issue);
 }
});
test('Instagram and TikTok need own-domain media; Facebook and LinkedIn support text',()=>{
 for(const network of ['instagram','tiktok'])assert.ok(assessDirectDraft({...draft,network},NOW).issues.includes('MEDIA_REQUIRED'));
 for(const network of ['facebook','linkedin'])assert.equal(assessDirectDraft({...draft,network},NOW).validDraft,true);
 for(const mediaUrl of [
 'http://garciloga.com/file.png',
 'https://evil.example/file.png',
 'https://garciloga.com.evil.example/file.png',
 'https://garciloga.com@evil.example/file.png',
 'https://garciloga.com/file.svg',
 'https://garciloga.com/file.png?token=abc',
 'https://garciloga.com/file.png#secret',
 ]){
  assert.ok(assessDirectDraft({...draft,network:'instagram',mediaUrl},NOW).issues.includes('INVALID_MEDIA_URL'),mediaUrl);
 }
});
test('strict ISO scheduled time with offset and reasonable bounded future window',()=>{
 for(const scheduledAt of [
 '2026-11-03T10:00:00-06:00',
 '2026-11-04T21:10:00-06:00',
 '2027-04-01T10:00:00-06:00',
 '2026-11-07T14:30:00',
 '2026-11-07',
 'not-a-date',
 ]){
  assert.ok(assessDirectDraft({...draft,scheduledAt},NOW).issues.includes('INVALID_SCHEDULE'),scheduledAt);
 }
 assert.equal(assessDirectDraft({...draft,scheduledAt:'2026-11-04T21:16:00-06:00'},NOW).validDraft,true);
});
test('endpoint authenticates owner before any analysis and never performs social writes',()=>{
 const api=src('app/api/admin/marketing/copilot/preflight/route.ts');
 for(const symbol of ['isTrustedBrowserRequest(req)','getServerUser()','supportSession()','requireOwner(user.id)','consumeRateLimit(','boundedJson(req,6500)','assessDirectDraft(body)'])
  assert.ok(api.includes(symbol),symbol);
 assert.doesNotMatch(api,/fetch\s*\(|post\/publish|graph\.facebook\.com|api\.linkedin\.com|mcp\.buffer|metricool/);
 assert.match(api,/Cache-Control.*no-store/);
 assert.match(api,/return Response\.json\(result/);
 const page=src('app/admin/marketing/copilot/page.tsx');
 for(const symbol of ['getServerUser()','requireOwner(user.id)','notFound()','<DirectPublishingPreflight/>'])
  assert.ok(page.includes(symbol),symbol);
});
test('UI discloses dry run clearly; credentials are never accepted or persisted',()=>{
 const ui=src('app/admin/marketing/copilot/preflight.tsx');
 assert.match(ui,/MODO SEGURO · SIN PUBLICAR/);
 assert.match(ui,/No se guardó ni publicó contenido/);
 assert.match(ui,/canPublish===false/);
 assert.doesNotMatch(ui,/localStorage|sessionStorage|NEXT_PUBLIC_.*KEY|secretKey/);
 const core=src('lib/nara-copilot/direct-publishing.mjs');
 assert.doesNotMatch(core,/fetch\s*\(|axios|http\.request|createAdminSupabase|service_role/);
});
