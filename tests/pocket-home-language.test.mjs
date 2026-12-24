import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadTs} from './helpers/load-typescript.mjs';
const {POCKET_HOME_COPY,pocketHomeText,pocketHomeMessages}=loadTs('lib/horizonte/pocket-home.ts');
const read=file=>readFileSync(file,'utf8');
const own=['page','mobile-workday','pocket-leave-preview'].map(f=>`app/mobile/${f}.tsx`);
const tools=['mobile-toolkit','mobile-notices','private-mobile-notes','mobile-video-recorder','mobile-support-evidence','mobile-push-settings','mobile-widget-settings','mobile-formal-evidence'].map(f=>`app/mobile/${f}.tsx`);
const literals=source=>[...source.matchAll(/\bt\((?:"([^"]+)"|'([^']+)')\)/g)].map(m=>m[1]??m[2]);
const catalog=locale=>Object.assign({},...['ui','home','client-extension','social','mixed','suggestions','complete','extension'].map(name=>JSON.parse(read(`lib/localization/${locale}-${name}.json`))));

// Si falla: se agregó un texto al inicio de Pocket. Añádelo a lib/horizonte/pocket-home.ts.
test('every Pocket home text has a translation in every language',()=>{
 for(const locale of ['en','pt','fr']){
  const messages={...catalog(locale),...pocketHomeMessages(locale)};
  const missing=[...own,...tools].flatMap(file=>literals(read(file)).filter(text=>!Object.hasOwn(messages,text)).map(text=>file+': '+text));
  assert.deepEqual(missing,[],locale);
 }
 assert.ok(own.concat(tools).flatMap(file=>literals(read(file))).length>150);
});
test('Spanish stays as authored and unknown data is never altered',()=>{
 assert.equal(pocketHomeText('es')('Solicitar días'),'Solicitar días');
 assert.deepEqual(pocketHomeMessages('es'),{});
 assert.equal(pocketHomeText('en')('Solicitar días'),'Request time off');
 assert.equal(pocketHomeText('en')('Política Norte 2026'),'Política Norte 2026');
 assert.equal(pocketHomeText('en')('constructor'),'constructor');
 for(const [key,row] of Object.entries(POCKET_HOME_COPY))assert.ok(row.length===3&&row.every(Boolean),key);
});
test('the device tools receive their own catalog and the generator scans them',()=>{
 const page=read('app/mobile/page.tsx'),script=read('scripts/localization-sections.mjs');
 assert.match(page,/sections\/\$\{locale\}-mobile\.json/);
 assert.match(page,/<LanguageProvider locale=\{locale\} messages=\{messages\}>/);
 for(const file of tools)assert.ok(script.includes("'"+file+"'"),file);
});
