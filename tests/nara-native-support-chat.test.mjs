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

test('the support launcher offers Nara first, next to WhatsApp and email',()=>{
  const launcher=read('app/components/support-launcher.tsx');
  const nara=launcher.indexOf('href="/help#nara-conocimiento"');
  assert.ok(nara>0,'Nara entry exists');
  assert.ok(nara<launcher.indexOf("'/help/tickets':'/login?next=%2Fhelp%2Ftickets'"),'Nara comes before creating a ticket');
  assert.ok(nara<launcher.indexOf('href={contact.whatsappHref}')&&nara<launcher.indexOf('href={contact.emailHref}'));
  assert.match(launcher,/\{naraKnowledge && <Link prefetch=\{false\} href="\/help#nara-conocimiento"/);
  for(const lang of ['es:','en:','pt:','fr:'])assert.match(launcher,new RegExp(lang+"\\{title:"));
  assert.match(read('app/layout.tsx'),/naraKnowledge=\{process\.env\.GARCILOGA_NARA_SITE_BRAIN_ENABLED==='1'\}/);
  // Before opening a ticket, the help center points to Nara.
  assert.match(read('app/help/page.tsx'),/\{naraKnowledgeEnabled && <PublicLink className="btn" href="#nara-conocimiento">Pregúntale a Nara<\/PublicLink>\}/);
});
