import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const publicPage=read('app/(public)/page.tsx');
const privatePage=read('app/inicio/page.tsx');
const motion=read('app/components/public-home-progressive-motion.tsx');

test('scroll-led motion belongs exclusively to the public homepage',()=>{
  assert.match(publicPage,/PublicHomeProgressiveMotion/);
  assert.match(publicPage,/<PublicHomeProgressiveMotion\s*\/>/);
  assert.match(motion,/main\.public-home/);
  assert.doesNotMatch(privatePage,/PublicHomeProgressiveMotion/);
});

test('motion is progressive enhancement, not hidden-content animation',()=>{
  assert.match(motion,/IntersectionObserver/);
  assert.match(motion,/\.unobserve\(entry\.target\)/);
  assert.match(motion,/element\.getClientRects\(\)\.length>0/);
  assert.doesNotMatch(motion,/opacity\s*:\s*0(?:\D|$)/);
  assert.doesNotMatch(motion,/addEventListener\(['"]scroll/);
  assert.match(motion,/observer\.disconnect\(\)/);
  assert.match(motion,/animation\.cancel\(\)/);
});

test('accessibility and mobile motion preferences are preserved',()=>{
  assert.match(motion,/prefers-reduced-motion: reduce/);
  assert.match(motion,/prefers-contrast: more/);
  assert.match(motion,/forced-colors: active/);
  assert.match(motion,/saveData/);
  assert.match(motion,/pointer:coarse/);
  assert.match(motion,/opacity only/);
  assert.match(motion,/element\.id==='arbol-interactivo'/);
  assert.match(motion,/\.ppt-links/);
  assert.match(motion,/\.ppt-node/);
});

test('public scroll reveal is unmistakable in mobile and desktop, not a 310ms opacity wash',()=>{
  assert.match(motion,/\.g26-mobile-hero-copy/);
  assert.match(motion,/\.g26-mobile-glass-journey/);
  assert.match(motion,/\.g26-mobile-feature/);
  assert.match(motion,/\.public-actions/);
  assert.match(motion,/strokeDashoffset/);
  assert.match(motion,/strokeDasharray/);
  assert.match(motion,/getTotalLength\(\)/);
  assert.match(motion,/duration:touch\?710:860/);
  assert.match(motion,/translate3d\(0/);
  assert.doesNotMatch(motion,/duration:touch\?310:650/);
  assert.doesNotMatch(motion,/opacity:\.82/);
});
