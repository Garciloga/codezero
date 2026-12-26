import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const gate=read('lib/enterprise-quote-owner-actions-server.ts');
const api=read('app/api/enterprise-modular/owner-decision/route.ts');
const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
const client=read('app/admin/direccion/cotizaciones/quote-owner-decision-controls.tsx');
const lifecycle=read('lib/enterprise-quote-lifecycle-proposal.ts');
const service=read('lib/enterprise-quote-owner-review-server.ts');
const ddl=read('docs/commercial/sql/enterprise_modular_quotes_REVIEW_ONLY.sql');
const rpc=read('docs/commercial/sql/enterprise_modular_quote_commit_REVIEW_ONLY.sql');

test('owner decision feature switch requires separate QA flags and verified sandbox',()=>{
 assert.match(gate,/enterpriseQuotePersistenceEnabled\(env\)/);
 assert.match(gate,/enterpriseQuoteReviewEnabled\(env\)/);
 assert.match(gate,/GARCILOGA_ENTERPRISE_QUOTE_OWNER_ACTIONS==='1'/);
 assert.match(gate,/import 'server-only'/);
});
test('owner-decision endpoint is a bounded, CSRF-checked, authenticated and rate-limited write',()=>{
 assert.match(api,/enterpriseQuoteOwnerActionsEnabled\(\)/);
 assert.match(api,/DECISIONS_NOT_AVAILABLE/);
 assert.match(api,/trustedWorkspaceMutation\(req\)/);
 assert.match(api,/getServerUser\(\)/);
 assert.match(api,/consumeRateLimit\(/);
 assert.match(api,/RATE_LIMIT_UNAVAILABLE/);
 assert.match(api,/boundedForm\(req,4096\)/);
 assert.match(api,/isUuid\(quoteId\)/);
 assert.match(api,/isUuid\(requestKey\)/);
 assert.match(api,/expectedRevision/);
 assert.match(api,/I_CONFIRM_NO_PAYMENT/);
});
test('submitted, active, unchanged, valid-priced quote and verified owner required',()=>{
 assert.match(api,/reviewOwnerDetail\(quoteId\)/);
 assert.match(api,/!detail\.amountVerified/);
 assert.match(api,/detail\.quote\.state!=='submitted'/);
 assert.match(api,/detail\.quote\.revision!==expectedRevision/);
 assert.match(api,/Date\.parse\(detail\.quote\.expiresAt\)<=Date\.now\(\)/);
 assert.match(api,/changeEnterpriseQuote\(/);
 assert.doesNotMatch(api,/stripe\.|checkout\.sessions|createAdminSupabase|\.insert\(|\.update\(|\.upsert\(/);
 assert.match(api,/createsCharge:false,grantsEntitlements:false/);
});
test('rejection reason is validated and recorded in append-only proposal history',()=>{
 assert.match(api,/REJECTION_REASON_REQUIRED/);
 assert.match(lifecycle,/decisionReason=reason/);
 assert.match(ddl,/decision_reason text/);
 assert.match(ddl,/event_kind <> 'reject'/);
 assert.match(rpc,/QUOTE_REJECTION_REASON_REQUIRED/);
 assert.match(rpc,/decision_reason/);
 assert.match(service,/decisionReason:x\.decision_reason/);
 assert.match(page,/Motivo de rechazo:/);
});
test('owner UI requires explicit check and never exposes live purchase actions',()=>{
 assert.match(page,/ownerActionsEnabled&&detail\.amountVerified/);
 assert.match(page,/detail\.quote\.state==='submitted'/);
 assert.match(page,/QuoteOwnerDecisionControls/);
 assert.match(client,/crypto\.randomUUID\(\)/);
 assert.match(client,/useRef/);
 assert.match(client,/attempt\.current\?\.fingerprint!==fingerprint/);
 assert.match(client,/attempt\.current!\.requestKey/);
 assert.match(api,/reviewOwnerDecisionReplay\(/);
 assert.match(api,/replayed:true/);
 assert.match(service,/reviewOwnerDecisionReplay/);
 assert.match(service,/\.eq\('request_key',args\.requestKey\)/);
 assert.match(service,/data\.actor_id!==ownerId/);
 assert.match(service,/data\.decision_reason!==args\.reason\?\.trim\(\)/);
 assert.match(api,/reason:decision==='reject'/);
 assert.match(client,/credentials:'same-origin'/);
 assert.match(client,/router\.refresh\(\)/);
 assert.match(client,/Confirmo que revisé la cotización/);
 assert.match(client,/Aprobar comercialmente/);
 assert.match(client,/Rechazar con motivo/);
 assert.doesNotMatch(client,/stripe\.|checkout\.sessions|createAdminSupabase/);
});
