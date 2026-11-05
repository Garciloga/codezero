import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeMetaDraft,assessMetaDraftConnection,safeMetaDraft,META_DRAFT_STATES} from '../lib/nara-copilot/meta-drafts.mjs';

const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T08:00:00.000Z');
const uuid='ba2d9e96-8924-4c8f-ad83-3420a95f6a6f';
const base={network:'facebook',caption:'Prisma conecta decisiones y consecuencias.',mediaUrl:'',
 scheduledAt:new Date(now+3600*1000).toISOString(),idempotencyKey:uuid};
const conn={
 status:'pending_publish_review',
 selected_networks:['facebook','instagram'],
 selected_page_id:'123456789012345',
 selected_ig_id:'987654321987654',
 permissions_verified_at:new Date(now-1000).toISOString(),
 token_expires_at:new Date(now+60*86400000).toISOString(),
};

test('QA Meta drafts normalize valid owner content but never grant publishing',()=>{
 const a=normalizeMetaDraft(base,now);
 assert.equal(a.valid,true);assert.equal(a.canPublish,false);
 assert.equal(a.normalized.network,'facebook');
 assert.equal(a.normalized.scheduledAt,base.scheduledAt);
 assert.equal(a.normalized.mediaUrl,null);
 assert.equal(a.normalized.idempotencyKey,uuid);
 assert.deepEqual(META_DRAFT_STATES,['pending_review','cancelled']);
});

test('Instagram draft requires official media and blocks other networks',()=>{
 const ig=normalizeMetaDraft({...base,network:'instagram'},now);
 assert.equal(ig.valid,false);assert.ok(ig.issues.includes('MEDIA_REQUIRED'));
 const validIg=normalizeMetaDraft({...base,network:'instagram',mediaUrl:'https://garciloga.com/campaign/cover.png'},now);
 assert.equal(validIg.valid,true);
 for(const network of ['linkedin','tiktok','__proto__','']){
  const draft=normalizeMetaDraft({...base,network},now);
  assert.equal(draft.valid,false,network);
  assert.ok(draft.issues.includes('INVALID_NETWORK'),network);
 }
});

test('Strict content, media, schedule, and replay key validation',()=>{
 for(const mutation of [
  {caption:''},
  {caption:'sk-abcdefghijklmnopqrstuvwxyz012345'},
  {mediaUrl:'https://evil.example/image.png'},
  {mediaUrl:'https://garciloga.com/image.png?access_token=not-public'},
  {scheduledAt:new Date(now+2*60000).toISOString()},
  {scheduledAt:'2026-12-10T17:00:00'},
  {idempotencyKey:'invalid'},
  {idempotencyKey:'00000000-0000-0000-0000-000000000000'},
 ]){
  const draft=normalizeMetaDraft({...base,...mutation},now);
  assert.equal(draft.valid,false,JSON.stringify(mutation));
  assert.equal(draft.canPublish,false);
 }
});

test('Selection gate requires original verified owner assets and live token',()=>{
 assert.equal(assessMetaDraftConnection(conn,'facebook',now),null);
 assert.equal(assessMetaDraftConnection(conn,'instagram',now),null);
 assert.equal(assessMetaDraftConnection({...conn,status:'pending_page_selection'},'facebook',now),'META_SELECTION_REQUIRED');
 assert.equal(assessMetaDraftConnection({...conn,selected_networks:['facebook']},'instagram',now),'NETWORK_NOT_SELECTED');
 assert.equal(assessMetaDraftConnection({...conn,selected_ig_id:null},'instagram',now),'INSTAGRAM_NOT_LINKED');
 assert.equal(assessMetaDraftConnection({...conn,selected_page_id:null},'facebook',now),'PAGE_NOT_SELECTED');
 assert.equal(assessMetaDraftConnection({...conn,permissions_verified_at:null},'facebook',now),'PERMISSIONS_UNVERIFIED');
 assert.equal(assessMetaDraftConnection({...conn,token_expires_at:new Date(now-1000).toISOString()},'facebook',now),'OAUTH_REAUTH_REQUIRED');
});

test('Draft responses expose no Meta tokens, secrets, idempotency keys or hashes',()=>{
 const draft=safeMetaDraft({
  id:uuid,network:'instagram',caption:'Mensaje',media_url:'https://garciloga.com/campaign/cover.png',
  scheduled_at:base.scheduledAt,status:'pending_review',
  created_at:base.scheduledAt,updated_at:base.scheduledAt,
  token_ciphertext:'SENSITIVE',page_token_ciphertext:'SENSITIVE',payload_hash:'SENSITIVE',
  idempotency_key:'SENSITIVE',selected_page_id:'SENSITIVE',
 });
 assert.equal(draft.canPublish,false);assert.equal(draft.published,false);
 const out=JSON.stringify(draft);
 assert.equal(out.includes('SENSITIVE'),false);
 assert.equal(draft.network,'instagram');
});

test('QA private draft schema is fail-closed with idempotency and no publishable statuses',()=>{
 const sql=text('supabase/migrations/20261105083000_nara_social_post_drafts_qa_v1.sql');
 for(const item of [
  'public.nara_social_post_drafts','actor_user_id','idempotency_key',
  'unique(actor_user_id,idempotency_key)',"status in ('pending_review','cancelled')",
  'enable row level security',
  'revoke all on table public.nara_social_post_drafts from public,anon,authenticated',
  'grant select,insert,update,delete on table public.nara_social_post_drafts to service_role',
 ])assert.ok(sql.includes(item),item);
 assert.doesNotMatch(sql,/create policy|grant .* to authenticated|status in \([^)]*\bpublished\b/);
});

test('Draft write and list enforce owner authorization, CSRF, QA origin/DB and bounded input',()=>{
 const src=text('app/api/admin/marketing/copilot/drafts/route.ts');
 for(const item of [
  'isTrustedBrowserRequest(req)','requireOwner(user.id)','getServerUser()','supportSession()',
  "process.env.VERCEL_ENV==='preview'",
  'https://nara-qa.garciloga.com','https://lfbviwinvgcydgcpfezp.supabase.co',
  'requireMetaConfig(req.url)','consumeRateLimit(','boundedJson(req,7000)',
  'normalizeMetaDraft(body)','assessMetaDraftConnection(',
  "from('nara_social_post_drafts')",
  'createHash(\'sha256\')','error.code!==\'23505\'','IDEMPOTENCY_CONFLICT',
  "status:'pending_review'",'actor_user_id:verified.user.id',
  'canPublish:false','published:false',
 ])assert.ok(src.includes(item),item);
 assert.doesNotMatch(src,/graph\.facebook\.com|instagram\.com\/media_publish|\/me\/feed|\/media_publish/);
});

test('Cancellation is owner-scoped and cannot promote content to published',()=>{
 const src=text('app/api/admin/marketing/copilot/drafts/cancel/route.ts');
 for(const item of [
  'isTrustedBrowserRequest(req)','requireOwner(user.id)','supportSession()',
  "process.env.VERCEL_ENV!=='preview'",
  'consumeRateLimit(','boundedJson(req,512)',
  "p_action:'cancelled'",".eq('actor_user_id',user.id)",
  ".select('id,status')",'.rpc(\'nara_editorial_transition_qa\')',
  "p_action:'cancelled'",'canPublish:false','published:false',
 ])assert.ok(src.includes(item),item);
 assert.doesNotMatch(src,/graph\.facebook\.com|instagram\.com\/media_publish/);
});

test('Owner UI shows explicit review-only guard and basic no-publish workflow',()=>{
 const page=text('app/admin/marketing/copilot/page.tsx');
 const component=text('app/admin/marketing/copilot/meta-drafts.tsx');
 assert.ok(page.includes('<MetaDraftsPanel'));
 assert.ok(page.includes("status={metaConnectionStatus}"));
 assert.ok(page.includes('selectedNetworks={selectedMetaNetworks}'));
 for(const item of [
  'MODO QA · ENVÍO BLOQUEADO',
  'no existe envío automático activo',
  '/api/admin/marketing/copilot/drafts',
  '/api/admin/marketing/copilot/drafts/cancel',
  'idempotency.current',
  'Guardar para revisión','Cancelar borrador',
  'pending_review',
 ])assert.ok(component.includes(item),item);
 assert.doesNotMatch(component,/\/api\/admin\/marketing\/copilot\/meta\/publish|publishContent\(/);
});
