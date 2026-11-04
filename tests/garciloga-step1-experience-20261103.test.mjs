import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const styles=read('app/garciloga-step1-experience-20261103.css');
const layout=read('app/layout.tsx');
const mobile=read('app/components/mobile-tabs.tsx');
const menu=read('app/suite-navigation-20261103.css');
const search=read('app/navigation-search.css');
const chrome=read('app/orbit-x-scroll-glass-header-20261029.css');
const cta=read('app/components/suite-cta.tsx');

test('shared step-1 visual layer respects the configured Garciloga appearance',()=>{
 assert.match(layout,/import '\.\/suite-navigation-20261103\.css';\s*import '\.\/garciloga-step1-experience-20261103\.css';/);
 for(const token of ['--vivo-sidebar-text','--vivo-text','--vivo-focus','--vivo-primary']){
  assert.ok(styles.includes('var('+token),'Missing theme token '+token);
 }
 assert.match(styles,/\.suite-cta > :is\(h2,p\)/);
 assert.match(styles,/-webkit-text-fill-color:var\(--vivo-sidebar-text/);
 assert.doesNotMatch(cta,/style=\{\{color:/);
 assert.doesNotMatch(styles,/(?:background|color|border-color):\s*#[0-9a-f]{3,8}\b/i);
 assert.match(styles,/@media \(forced-colors:active\)/);
 assert.match(styles,/@media \(prefers-contrast:more\)/);
});

test('private navigation, search and scrolling header use sidebar palette in every mode',()=>{
 assert.match(menu,/border-top:1px solid color-mix\(in srgb,var\(--vivo-sidebar-text/);
 assert.match(menu,/background:var\(--vivo-sidebar-card\);color:var\(--vivo-sidebar-text/);
 assert.match(search,/color-mix\(in srgb,var\(--vivo-sidebar-text/);
 assert.match(chrome,/var\(--vivo-sidebar, #073a2d\) 94%, transparent/);
 assert.doesNotMatch(chrome,/var\(--vivo-sidebar, #073a2d\) 68%, transparent/);
});

test('mobile navigation keeps the four existing destinations and role guards',()=>{
 const segment=mobile.slice(mobile.indexOf("workspace==='platform'"),mobile.indexOf(":workspace==='company'"));
 assert.match(segment,/platformTabAllowed/);
 assert.match(segment,/href:'\/admin\/metrics',label:t\.analysis/);
 assert.match(segment,/href:'\/admin\/clients'/);
 assert.match(mobile,/const showTeams=Boolean\(orgId&&teamTabAllowed\)/);
 assert.match(mobile,/companyTabAllowed&&orgId/);
 assert.match(mobile,/aria-current=\{item\.selected/);
 const nav=read('lib/navigation-workspaces.ts');
 assert.match(nav,/item\('Harkat','\/admin\/crm','company'\)/);
});

test('smaller devices keep full width cards, readable dock labels and table overflow',()=>{
 assert.match(styles,/@media screen and \(max-width:900px\)/);
 assert.match(styles,/overflow-wrap:break-word/);
 assert.match(styles,/-webkit-line-clamp:2/);
 assert.match(styles,/min-height:48px/);
 assert.match(styles,/overscroll-behavior-inline:contain/);
 assert.match(styles,/@media screen and \(max-width:380px\)/);
 assert.doesNotMatch(styles,/display:\s*none\s*!important/);
});
