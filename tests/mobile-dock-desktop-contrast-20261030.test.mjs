import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const mobile=readFileSync(new URL('../app/(public)/orbit-x-mobile-home.css',import.meta.url),'utf8');
const landing=readFileSync(new URL('../app/components/public-mobile-landing.tsx',import.meta.url),'utf8');
const header=readFileSync(new URL('../app/components/public-header.tsx',import.meta.url),'utf8');
const orbit=readFileSync(new URL('../app/components/orbit-surface.module.css',import.meta.url),'utf8');

test('public Android dock sits at the gesture edge with compact, accessible tap targets',()=>{
  assert.match(mobile,/\.g26-mobile-bottom-nav\{[\s\S]*?position:fixed;bottom:0/);
  assert.match(mobile,/min-width:0;min-height:48px;display:flex/);
  assert.match(mobile,/calc\(3px \+ env\(safe-area-inset-bottom,0px\)\)/);
  assert.match(mobile,/\.public-home:has\(\.g26-mobile-home\)\{padding-bottom:80px\}/);
  assert.match(mobile,/bottom:calc\(72px \+ env\(safe-area-inset-bottom,0px\)\)/);
  assert.match(landing,/g26-mobile-bottom-nav/);
});

test('mobile homepage has one persistent panel shortcut rather than a header duplicate',()=>{
  assert.match(mobile,/\.public-site:has\(\.g26-mobile-home\) \.public-header \.public-auth\{display:none !important\}/);
  assert.match(header,/href="\/dashboard">Ir a mi panel/); // Desktop still has account access.
  assert.match(landing,/g26-mobile-bottom-nav/);
});

test('desktop green hero and spotlight actions use the paired, theme-aware foreground',()=>{
  assert.match(orbit,/--orbit-cta-ink:var\(--user-accent-foreground,#fff\)/);
  assert.match(orbit,/\.heroSpotlight>a\{[\s\S]*?background:var\(--orbit-accent\);color:var\(--orbit-cta-ink\)/);
  assert.doesNotMatch(orbit,/--orbit-cta-ink:var\(--vivo-positive-text/);
});
