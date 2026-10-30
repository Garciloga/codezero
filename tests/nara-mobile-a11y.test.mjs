import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const ui=src('app/components/nara-assistant.tsx');
const css=src('app/components/nara-assistant.module.css');

test('Conversation remains keyboard-scrollable and accessible without auto-focusing',()=>{
  assert.match(ui,/ref=\{conversationViewport\}/);
  assert.match(ui,/tabIndex=\{0\}/);
  assert.match(ui,/role="log" aria-live="polite"/);
  assert.match(ui,/aria-relevant="additions"/);
  assert.match(ui,/viewport\.scrollTop=viewport\.scrollHeight/);
  assert.match(ui,/\},\[turns\.length,resolved\]\)/);
  assert.doesNotMatch(ui,/scrollIntoView\(/);
  assert.match(css,/overscroll-behavior:contain/);
  assert.match(css,/\.panel \.conversation:focus-visible/);
});
test('Selected ticket details have distinct screen-reader names and a bounded live count',()=>{
  assert.match(ui,/aria-label=\{\`Incluir detalle \$\{index\} en el ticket\`\}/);
  assert.match(ui,/aria-controls="nara-share-preview"/);
  assert.match(ui,/id="nara-share-preview"/);
  assert.match(ui,/className=\{styles\.shareCounter\} role="status" aria-live="polite"/);
  assert.match(ui,/Se compartirán \{sharedSummary\?\.details\.length\?\?0\} de \{summary\.details\.length\} detalles adicionales/);
  // Do not announce the full private preview again every time a checkbox changes.
  assert.doesNotMatch(ui,/className=\{styles\.sharePreview\} aria-live/);
});
test('Android-sized screens use readable touch inputs, buttons and contained summaries',()=>{
  assert.match(css,/@media\(max-width:600px\)/);
  assert.match(css,/\.input\{font-size:16px;min-height:48px\}/);
  assert.match(css,/\.edit\{min-height:44px\}/);
  assert.match(css,/\.starter,\.replyLink\{min-height:44px\}/);
  assert.match(css,/\.summaryItem\{flex-wrap:wrap/);
  assert.match(ui,/aria-describedby="nara-question-help"/);
  assert.match(ui,/Máximo 280 caracteres/);
});
test('Navigation and data handling do not gain new capabilities from accessibility changes',()=>{
  assert.doesNotMatch(ui,/fetch\(|createAdminSupabase|mutate_support_ticket/);
  assert.match(ui,/stageNaraTicketHandoff\(sessionStorage,userId,sharedSummary,Date\.now\(\)\)/);
  assert.match(ui,/privacyWarnings.length>0\)return/);
});
