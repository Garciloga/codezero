import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const launcher=load('app/components/support-launcher.tsx');
const supportCss=load('app/support-launcher.css');
const perfCss=load('app/inicio-android-stability-20261024.css');
const layout=load('app/layout.tsx');
const inicio=load('app/inicio/page.tsx');
const locale=load('lib/localization/support-launcher-copy.ts');

test('support no longer responds to every DOM class/childList update on Inicio',()=>{
  assert.match(launcher,/attributeFilter:\['open','aria-modal','hidden'\]/);
  assert.doesNotMatch(launcher,/childList:true/);
  assert.doesNotMatch(launcher,/attributeFilter:[^\n]*'class'/);
  assert.match(launcher,/document\.addEventListener\('toggle',schedule,true\)/);
  assert.match(launcher,/document\.removeEventListener\('toggle',schedule,true\)/);
  assert.match(launcher,/size\.disconnect\(\)/);
});

test('help center remains functional, translated and accessible',()=>{
  for(const token of [
    'aria-haspopup="dialog"','aria-expanded={open}','aria-controls="garciloga-support-panel"',
    'aria-labelledby="garciloga-support-title"','aria-describedby="garciloga-support-intro"',
    'aria-label={words.close}',"href={authenticated?'/help/tickets':'/login?next=%2Fhelp%2Ftickets'}",
    'href="/help/tickets"','href={contact.whatsappHref}','href={contact.emailHref}',
    'rel="noopener noreferrer"','prefetch={false}',
  ])assert.ok(launcher.includes(token),token);
  assert.match(launcher,/gx-support-action-primary/);
  assert.match(launcher,/gx-support-channels/);
  for(const lang of ['es:','en:','pt:','fr:'])assert.ok(locale.includes(lang),lang);
  for(const label of ['ticketDetail','historyDetail','otherChannels','footnote']) {
    assert.equal((locale.match(new RegExp(label+':','g'))??[]).length,4,label);
  }
  assert.ok(!locale.includes('Correo institucional'),'avoid presenting Gmail as an institutional-domain account');
});

test('small screens have a compact, safe-area-aware panel without corrupting the page height',()=>{
  assert.match(supportCss,/width:min\(410px,calc\(100vw - 32px\)\)/);
  assert.match(supportCss,/@media\(max-width:480px\)/);
  assert.match(supportCss,/max-height:calc\(100dvh/);
  assert.match(supportCss,/overflow-wrap:anywhere/);
  assert.match(supportCss,/@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(supportCss,/body:has\(\.gx-support\)\s*\{\s*padding-bottom/);
  assert.equal((supportCss.match(/{/g)||[]).length,(supportCss.match(/}/g)||[]).length);
});

test('Inicio first-paints before optional insights and limits perpetual Android motion',()=>{
  assert.match(inicio,/const insightPromise=loadHomeInsights/);
  assert.match(inicio,/const data=await studentData/);
  assert.match(inicio,/<Suspense fallback=/);
  assert.match(inicio,/async function StudentInsightPanel/);
  assert.match(inicio,/getServerUser\(\),searchParams,accountNavigation\(\),localeContext\(\),serverTranslator\(\)/);
  assert.match(perfCss,/@media \(hover:none\) and \(pointer:coarse\)/);
  assert.match(perfCss,/animation:none!important/);
  assert.match(perfCss,/animation-timeline:auto!important/);
  assert.match(perfCss,/@media \(prefers-reduced-motion:reduce\)/);
  assert.equal((perfCss.match(/{/g)||[]).length,(perfCss.match(/}/g)||[]).length);
  assert.ok(layout.indexOf('inicio-android-stability-20261024.css')>layout.indexOf('garciloga-visible-motion-20261024.css'));
});
