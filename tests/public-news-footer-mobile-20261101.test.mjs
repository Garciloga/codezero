import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

const news=read('app/news/page.tsx');
const newsCss=read('app/news/news-mobile-responsive.css');
const footer=read('app/components/public-footer.tsx');
const footerCss=read('app/components/public-footer-responsive.css');
const social=read('app/components/garciloga-social-links.tsx');
const socialCss=read('app/components/garciloga-social-links.module.css');
const destinations=read('lib/garciloga-social-links.ts');

test('news mobile hero uses its real route, a bounded grid and full-width CTA actions',()=>{
 assert.match(news,/import "\.\/news-mobile-responsive.css"/);
 assert.match(news,/className="wrap editorial-page public-news"/);
 assert.match(newsCss,/\.public-site \.public-news \.editorial-hero\{[\s\S]*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(newsCss,/\.public-news \.editorial-hero \.pill\{[\s\S]*max-width:100%/);
 assert.match(newsCss,/\.public-news \.editorial-hero \.public-actions,[\s\S]*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(newsCss,/\.public-news \.public-actions \.btn\{[\s\S]*width:100%/);
 assert.match(newsCss,/\.public-site:has\(\.public-news\) \.public-header-inner\{[\s\S]*grid-template-areas:"brand locale" "auth navigation"/);
 assert.doesNotMatch(newsCss,/overflow-x:hidden|100vw\s*;/);
});

test('public footer places Legal and Síguenos in separate full-width mobile rows',()=>{
 assert.match(footer,/import "\.\/public-footer-responsive.css"/);
 assert.match(footer,/className="public-footer-social"/);
 assert.match(footer,/public-footer-legal/);
 assert.match(footerCss,/\.public-footer-legal,[\s\S]*\.public-footer-social\{\s*grid-column:1\/-1/);
 assert.match(footerCss,/\.public-footer-social nav\{\s*display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.match(footerCss,/env\(safe-area-inset-bottom,0px\)/);
});

test('social marks are real local SVG vectors and use only verified official destinations',()=>{
 for(const key of ['instagram','facebook','tiktok','linkedin']){
  assert.ok(social.includes(key+': "'),key);
  assert.ok(destinations.includes('key: "'+key+'"'),key);
 }
 assert.match(social,/viewBox=\{brandViewBoxes\[key\]\}/);
 assert.match(social,/<path d=\{brandPaths\[key\]\}\/>/);
 assert.doesNotMatch(social,/const monograms|\{monograms\[key\]\}/);
 assert.match(social,/rel="noopener noreferrer"/);
 assert.match(social,/aria-label=\{`Visitar Garciloga/);
 assert.match(socialCss,/\.brandIcon\{[\s\S]*fill:currentColor/);
 assert.match(socialCss,/\.compact\{display:grid/);
 assert.match(socialCss,/@media\(forced-colors:active\)/);
 assert.equal((destinations.match(/key: "/g)||[]).length,4);
});
