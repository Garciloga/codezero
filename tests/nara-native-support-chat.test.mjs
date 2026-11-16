import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {NARA_KNOWLEDGE_SUGGESTIONS} from '../lib/nara/site-suggestions.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const golden=JSON.parse(read('docs/nara/native-ai-golden-cases.json'));

test('every suggested question is a human-reviewed grounded golden case',()=>{
  assert.ok(NARA_KNOWLEDGE_SUGGESTIONS.length>=3);
  for(const question of NARA_KNOWLEDGE_SUGGESTIONS){
    const item=golden.find(c=>c.question===question);
    assert.ok(item,question);
    assert.equal(item.reviewed,true,question);
    assert.equal(item.expectedStatus,'grounded_excerpt',question);
  }
});

test('the help center embeds Nara behind the same gate as its API',()=>{
  const help=read('app/help/page.tsx');
  assert.match(help,/const naraKnowledgeEnabled = process\.env\.GARCILOGA_NARA_SITE_BRAIN_ENABLED === '1';/);
  assert.match(help,/\{naraKnowledgeEnabled && <div id="nara-conocimiento"/);
  assert.match(help,/<NaraKnowledgeChat authenticated=\{Boolean\(user\)\}/);
  assert.doesNotMatch(help,/href="\/nara\/conocimiento"/,'no longer hidden behind a link to another page');
  const route=read('app/api/nara/conocimiento/route.ts');
  assert.match(route,/GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1'/);
});

test('the chat only calls the cited-excerpt API and keeps history in memory',()=>{
  const chat=read('app/components/nara-knowledge-chat.tsx');
  assert.match(chat,/fetch\('\/api\/nara\/conocimiento'/);
  assert.equal((chat.match(/fetch\(/g)||[]).length,1);
  assert.doesNotMatch(chat,/localStorage|sessionStorage|indexedDB/);
  assert.match(chat,/no genera respuestas ni consulta datos privados/);
  // Logged-out visitors see the panel but cannot send questions.
  assert.match(chat,/if\(loading\|\|!value\|\|!authenticated\)return;/);
  assert.match(chat,/Inicia sesión para preguntar/);
  // The dedicated page reuses the same component; the old chat is gone.
  assert.match(read('app/nara/conocimiento/page.tsx'),/<NaraKnowledgeChat authenticated compact\/>/);
  assert.equal(existsSync(new URL('../app/nara/conocimiento/client.tsx',import.meta.url)),false);
});
