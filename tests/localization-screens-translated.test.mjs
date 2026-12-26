import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {authoredStrings} from '../scripts/localization-audit.mjs';
// A dictionary entry is useless if the screen never asks for it: every company screen with authored
// Spanish must go through the translator (LocalizedServer/LocalizedClient, t()) or its own per-locale copy.
const TRANSLATES=/Localized(?:Content|Client|Server)|translateTree|useLanguage|serverTranslator|localeContext|i18n\b|locale\b/i;
// Internal administration is pending; the others are internal demos or receive per-locale copy from their parent.
const PENDING=/^app\/(?:admin|internal|demo-prisma|prisma-evolution\/qa)\//;
const OWN_COPY=new Set(['app/(public)/login/layout.tsx','app/detroid/experiencia/error.tsx','app/detroid/studio/editor.tsx','app/components/tool-lab-player.tsx','app/components/talent-commercial/decision-demo.tsx']);
test('company screens send their authored text through the translator',()=>{
 const missing=[];
 for(const name of fs.readdirSync('app',{recursive:true})){
  const file='app/'+String(name).replaceAll('\\','/');
  if(!file.endsWith('.tsx')||PENDING.test(file)||OWN_COPY.has(file)||file.startsWith('app/service-360/'))continue;
  const source=fs.readFileSync(file,'utf8');
  if(TRANSLATES.test(source))continue;
  const texts=[...authoredStrings(file,source)];
  if(texts.length>1)missing.push(`${file}: ${texts.slice(0,2).join(' | ')}`);
 }
 assert.deepEqual(missing,[]);
});
