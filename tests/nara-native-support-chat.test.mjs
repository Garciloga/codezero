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
  assert.match(help,/const naraKnowledgeEnabled = process\.env\.GARCILOGA_NARA_ENABLED === '1' && process\.env\.GARCILOGA_NARA_SITE_BRAIN_ENABLED === '1';/);
  assert.match(help,/\{naraKnowledgeEnabled \? <>/);
  assert.match(help,/<section id="nara-conocimiento" className=\{naraStyles\.hero\}/);
  assert.match(help,/¿En qué te ayudamos hoy\?/);
  assert.match(help,/<NaraKnowledgeChat authenticated=\{Boolean\(user\)\} loginHref="\/login\?next=%2Fhelp" initialQuestion=\{naraQuestion\}/);
  // Human channels sit right below Nara: WhatsApp, email and ticket.
  const people=help.indexOf('Si prefieres hablar con una persona');
  assert.ok(people>help.indexOf('<NaraKnowledgeChat'));
  for(const token of ['href={contact.whatsappHref}','href={contact.emailHref}','href={ticketHref}'])assert.ok(help.indexOf(token)>people,token);
  // A launcher question arrives as ?nara= and is bounded before use.
  assert.match(help,/nara\.trim\(\)\.slice\(0, 280\)/);
  // Without the flag the help center keeps its previous header.
  assert.match(help,/: <>\n      <header className="gds-block gds-page-intro public-section gds-intro-row">/);
  assert.doesNotMatch(help,/href="\/nara\/conocimiento"/,'no longer hidden behind a link to another page');
  const route=read('app/api/nara/conocimiento/route.ts');
  assert.match(route,/GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1'/);
});

test('the chat only calls the cited-excerpt API and keeps history in memory',()=>{
  const chat=read('app/components/nara-knowledge-chat.tsx');
  assert.match(chat,/fetch\('\/api\/nara\/conocimiento'/);
  // Phase 7: the ONLY other call is the anonymous vote, to Nara's own feedback endpoint.
  assert.match(chat,/fetch\('\/api\/nara\/conocimiento\/feedback'/);
  assert.equal((chat.match(/fetch\(/g)||[]).length,2);
  assert.match(chat,/body:JSON\.stringify\(\{helpful,source:turn\.answer\.sources\[0\]\?\.url\?\?null,receipt:turn\.answer\.feedbackReceipt\}\)/,
    'a vote carries only the vote and the source shown, never the question or the answer');
  assert.doesNotMatch(chat,/localStorage|sessionStorage|indexedDB/);
  assert.match(chat,/no genera respuestas ni consulta datos privados/);
  // Logged-out visitors see the panel but cannot send questions.
  assert.match(chat,/if\(loading\|\|!value\|\|!authenticated\)return;/);
  assert.match(chat,/Inicia sesión para preguntar/);
  // Steps are shown as a numbered list; «Me sirvió / No me sirvió» votes and «No me sirvió» offers a ticket.
  assert.match(chat,/<ol className=\{styles\.steps\}>/);
  assert.match(chat,/Me sirvió<\/button>/);
  assert.match(chat,/No me sirvió<\/button>/);
  assert.match(chat,/Abrir un ticket/);
  assert.match(chat,/Nara es un asistente automático de Garciloga y responde con páginas públicas verificadas/);
  // The dedicated page reuses the same component; the old chat is gone.
  assert.match(read('app/nara/conocimiento/page.tsx'),/<NaraKnowledgeChat authenticated\/>/);
  assert.equal(existsSync(new URL('../app/nara/conocimiento/client.tsx',import.meta.url)),false);
});

test('the support launcher offers Nara first, next to WhatsApp and email',()=>{
  const launcher=read('app/components/support-launcher.tsx');
  const nara=launcher.indexOf('href="/help#nara-conocimiento"');
  // The launcher card lets people ask right there: a GET to /help with ?nara=.
  assert.match(launcher,/<form className="gx-support-nara-form" action="\/help" method="get"/);
  assert.match(launcher,/name="nara" type="text" maxLength=\{280\}/);
  assert.ok(nara>0,'Nara entry exists');
  assert.ok(nara<launcher.indexOf("'/help/tickets':'/login?next=%2Fhelp%2Ftickets'"),'Nara comes before creating a ticket');
  assert.ok(nara<launcher.indexOf('href={contact.whatsappHref}')&&nara<launcher.indexOf('href={contact.emailHref}'));
  assert.match(launcher,/\{naraActive && naraKnowledge && <div className="gx-support-nara">/);
  for(const lang of ['es:','en:','pt:','fr:'])assert.match(launcher,new RegExp(lang+"\\{title:"));
  assert.match(read('app/layout.tsx'),/naraActive=\{process\.env\.GARCILOGA_NARA_ENABLED==='1'\} naraKnowledge=\{process\.env\.GARCILOGA_NARA_ENABLED==='1'&&process\.env\.GARCILOGA_NARA_SITE_BRAIN_ENABLED==='1'\}/);
  // Before opening a ticket, the help center points to Nara.
  assert.match(read('app/help/page.tsx'),/\{naraKnowledgeEnabled && <PublicLink className="btn" href="#nara-conocimiento">Pregúntale a Nara<\/PublicLink>\}/);
});
