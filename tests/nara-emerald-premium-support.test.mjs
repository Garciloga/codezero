import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const chat=readFileSync(new URL('../app/components/nara-knowledge-chat.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/components/nara-knowledge-chat.module.css',import.meta.url),'utf8');
const helpCss=readFileSync(new URL('../app/help/help-nara.module.css',import.meta.url),'utf8');
const guide=readFileSync(new URL('../lib/usage-guides/employee.ts',import.meta.url),'utf8');

test('Nara Emerald Premium keeps the verified-only API and anonymous feedback contract',()=>{
  assert.match(chat,/fetch\('\/api\/nara\/conocimiento'/);
  assert.match(chat,/fetch\('\/api\/nara\/conocimiento\/feedback'/);
  assert.match(chat,/feedbackReceipt/);
  assert.match(chat,/data-nara-disclosure/);
  assert.match(chat,/no ve información de tu cuenta/);
  assert.doesNotMatch(chat,/localStorage|sessionStorage|100%/);
});

test('Emerald Premium exposes working, accessible support entry points',()=>{
  assert.match(chat,/data-nara-emerald-premium/);
  assert.match(chat,/QUICK_ACTIONS\.map/);
  assert.match(chat,/onClick=\{\(\)=>void ask\(prompt\)\}/);
  assert.match(chat,/onClick=\{reset\}/);
  assert.match(chat,/href=\{ticketHref\}/);
  assert.match(chat,/aria-label="Preguntas de esta conversación"/);
  assert.match(chat,/aria-label="Guías y recursos de soporte"/);
  assert.match(chat,/href="\/guias\/pedir-vacaciones"/);
  assert.match(chat,/href="\/guias\/registrar-asistencia"/);
  assert.match(chat,/href="\/guias\/mis-documentos"/);
});

test('Responsive premium panels support narrow viewports and reduced motion',()=>{
  assert.match(css,/\.premiumLayout\s*\{/);
  assert.match(css,/@media\(max-width:860px\)/);
  assert.match(css,/@media\(max-width:620px\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(helpCss,/Emerald Premium/);
  assert.match(guide,/Nueva conversación/);
  assert.match(guide,/«Enviar»/);
});
