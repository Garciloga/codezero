import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const gate=read('scripts/detroid-integration-qa.mjs');
const publicCatalog=read('lib/detroid/scenarios/public-catalog.ts');
const server=read('lib/detroid/server.ts');
const attemptRepo=read('lib/detroid/supabase-attempt-repository.ts');
const comparison=read('app/components/detroid/experience/saved-attempt-comparison.tsx');
const supabase=read('supabase/config.toml');

test('reconciled branch runs both front-06 and QA-verified DBA suites without remote access',()=>{
 assert.match(gate,/feat\/detroid-chat-06-reconciled-dba/);
 assert.match(gate,/const dbaOk=execute\('dba-gate',process\.execPath,\['scripts\/detroid-dba-gate\.mjs'\]/);
 assert.match(gate,/detroidOk&&dbaOk/);
 assert.match(gate,/CODEZERO_DETROID:'0'/);
 assert.match(gate,/DETROID_PG_TEST_DSN:''/);
 assert.match(gate,/DETROID_PG_TEST_DISPOSABLE:''/);
 assert.doesNotMatch(gate,/supabase db push|vercel deploy|merge_pull_request/);
});

test('production publication requires canonical workspace and explicit release flag; catalog remains immutable',()=>{
 assert.match(publicCatalog,/Object\.freeze\(STAGE_OUTLINE\.flatMap/);
 assert.match(publicCatalog,/return Object\.freeze\(\{/);
 assert.match(publicCatalog,/chapterNumber === 1 \? 'sandbox' as const : 'unreleased' as const/);
 assert.match(server,/CODEZERO_DETROID_PRODUCTION==='1'&&workspaceProductionEnabled\(env\)/);
 assert.match(server,/personalChapterEntitled\(identity,id,version\)\?runtimeChapter\(id,version\):null/);
});

test('corporate persistence remains explicitly denied in the personal RPC adapter',()=>{
 assert.match(attemptRepo,/import 'server-only'/);
 assert.match(attemptRepo,/attempt\.organizationId!==null/);
 assert.match(attemptRepo,/CONTEXT_UNSUPPORTED/);
 assert.match(supabase,/\[db\.migrations\][\s\S]*?enabled = false/);
});

test('comparison presentation retains front-06 privacy type adaptation',()=>{
 assert.match(comparison,/type SavedComparison/);
 assert.match(comparison,/type PresentedDecision=NonNullable<SavedComparison\['nodes'\]/);
 assert.match(comparison,/type PresentedConsequences=NonNullable<SavedComparison\['nodes'\]/);
 assert.doesNotMatch(comparison,/side\.reason\b|side\.requestId\b/);
});
