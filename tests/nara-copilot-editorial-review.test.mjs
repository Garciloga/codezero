import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EDITORIAL_DECISIONS,EDITORIAL_STATUSES,normalizeEditorialDecision,
 canReviewMetaDraft,safeEditorialEvent} from '../lib/nara-copilot/meta-editorial.mjs';
const src=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const uuid='a81eabc0-0088-40c5-b89a-85ff3188ab08';
const replay='0886a001-243f-4c76-a5a4-e867d39aa138';

test('Editor only authorizes review hold, rejection or cancellation — no dispatch transition',()=>{
 assert.deepEqual(EDITORIAL_DECISIONS,['approved_hold','rejected','cancelled']);
 assert.deepEqual(EDITORIAL_STATUSES,['pending_review','approved_hold','rejected','cancelled']);
 for(const decision of EDITORIAL_DECISIONS){
  const result=normalizeEditorialDecision({id:uuid,idempotencyKey:replay,
   decision,reason:decision==='rejected'?'No cumple estándares':undefined});
  assert.equal(result.valid,true,decision);
  assert.equal(result.canPublish,false);
  assert.equal(result.normalized?.decision,decision);
 }
 for(const status of EDITORIAL_STATUSES){
  for(const decision of EDITORIAL_DECISIONS){
   assert.equal(canReviewMetaDraft(status,decision),
    status==='pending_review'||status==='approved_hold'&&decision==='cancelled');
  }
 }
});

test('Untrusted, malformed or unreplayable review decisions fail closed',()=>{
 for(const [input,issue] of [
  [null,'INVALID_DRAFT_ID'],
  [{id:'bad',idempotencyKey:replay,decision:'approved_hold'},'INVALID_DRAFT_ID'],
  [{id:uuid,idempotencyKey:'bad',decision:'approved_hold'},'INVALID_IDEMPOTENCY_KEY'],
  [{id:uuid,idempotencyKey:replay,decision:'published'},'INVALID_REVIEW'],
  [{id:uuid,idempotencyKey:replay,decision:'approved_hold',reason:'publish now'},'INVALID_REASON'],
  [{id:uuid,idempotencyKey:replay,decision:'rejected',reason:'no'},'REASON_REQUIRED'],
  [{id:uuid,idempotencyKey:replay,decision:'rejected',reason:'x'.repeat(301)},'INVALID_REASON'],
 ]){
  const result=normalizeEditorialDecision(input);
  assert.equal(result.valid,false,JSON.stringify(input));
  assert.ok(result.issues.includes(issue),issue);
  assert.equal(result.normalized,null);
 }
});

test('Immutable audit mapping exposes only safe editorial fields, not tokens or actor details',()=>{
 const mapped=safeEditorialEvent({
  id:replay,draft_id:uuid,action:'approved_hold',from_status:'pending_review',
  to_status:'approved_hold',review_note:null,occurred_at:'2026-11-05T08:00:00Z',
  token_ciphertext:'SECRET',actor_user_id:'SECRET',idempotency_key:'SECRET',payload_hash:'SECRET',
 });
 assert.equal(mapped.canPublish,false);
 assert.equal(mapped.action,'approved_hold');
 assert.equal(JSON.stringify(mapped).includes('SECRET'),false);
});

test('QA migration enforces bounded review statuses, immutable events, and atomic idempotent transitions',()=>{
 const schema=src('supabase/migrations/20261105093500_nara_copilot_editorial_review_qa_v1.sql');
 const lock=src('supabase/migrations/20261105094500_nara_editorial_immutable_delete_guard_qa.sql');
 for(const term of [
  "status in ('pending_review','approved_hold','rejected','cancelled')",
  'public.nara_social_post_draft_events','enable row level security',
  'revoke all on table public.nara_social_post_draft_events from public,anon,authenticated',
  'unique(actor_user_id,idempotency_key)',
  "action in ('created','approved_hold','rejected','cancelled')",
  'for update','nara_editorial_transition_qa',
  'grant execute on function public.nara_editorial_transition_qa(uuid,uuid,text,uuid,text) to service_role',
  "p_action='approved_hold' and d.scheduled_at <= now()+interval '15 minutes'",
  "jsonb_build_object('ok',true",
 ])assert.ok(schema.includes(term),term);
 assert.match(lock,/before update or delete/);
 assert.match(lock,/NARA_EDITORIAL_AUDIT_IMMUTABLE|nara_guard_editorial_audit_qa/);
 assert.doesNotMatch(schema,/'published'|'dispatch_ready'|http_post|graph\.facebook\.com/);
});

test('Review route requires exact QA preview/DB, owner role, CSRF and latest Meta selection',()=>{
 const api=src('app/api/admin/marketing/copilot/drafts/review/route.ts');
 for(const term of [
  'isTrustedBrowserRequest(req)',
  "process.env.VERCEL_ENV!=='preview'",
  'https://nara-qa.garciloga.com',
  'https://lfbviwinvgcydgcpfezp.supabase.co',
  'requireMetaConfig(req.url)','getServerUser()','supportSession()',
  'requireOwner(user.id)','consumeRateLimit(','boundedJson(req,1300)',
  'normalizeEditorialDecision(raw)','assessMetaDraftConnection(connection,draft.network)',
  'META_SELECTION_CHANGED','TARGET_DATE_TOO_SOON',
  "admin.rpc('nara_editorial_transition_qa'",
  "p_actor:user.id", 'canPublish:false,published:false,dispatchEnabled:false',
 ])assert.ok(api.includes(term),term);
 assert.doesNotMatch(api,/graph\.facebook\.com|media_publish|\/me\/feed|fetch\s*\(\s*['"]https/);
 const cancel=src('app/api/admin/marketing/copilot/drafts/cancel/route.ts');
 assert.ok(cancel.includes("rpc('nara_editorial_transition_qa'"));
 assert.ok(cancel.includes("p_action:'cancelled'"));
 assert.ok(!cancel.includes("update({status:'cancelled'"));
});

test('Owner studio renders held approval, reasoned rejection and immutable history without publishing',()=>{
 const ui=src('app/admin/marketing/copilot/meta-drafts.tsx');
 for(const marker of [
  'Aprobar contenido · Retener','Confirmar rechazo',
  'Historial verificable','No se envió nada a Meta.',
  'MODO QA · ENVÍO BLOQUEADO',
  "/api/admin/marketing/copilot/drafts/review",
 ])assert.ok(ui.includes(marker),marker);
 assert.doesNotMatch(ui,/publishContent\(|sendToMeta\(|graph\.facebook\.com|media_publish/);
});
