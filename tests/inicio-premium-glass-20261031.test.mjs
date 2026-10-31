import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const home=read('app/inicio/orbit-home.tsx');
const styles=read('app/inicio/orbit-action-hub.module.css');

test('Inicio Premium Glass displays real learner values rather than mockup numbers',()=>{
 assert.match(home,/data-premium-glass="inicio"/);
 assert.match(home,/percent===null\?'—':percent\+'%'/);
 assert.match(home,/position\?\.done==null\?'—':position\.done\+'\/'\+position\.total/);
 assert.match(home,/data\.certificates===null\?'—':data\.certificates/);
 assert.match(home,/data\.evidenceUnavailable\?'—':data\.strengths\.length/);
 assert.doesNotMatch(home,/72%|87%|78%|Math\.random\(/);
});

test('Quick access preserves role and feature authorization',()=>{
 assert.match(home,/prisma=detroidEnabled\(\)/);
 assert.match(home,/prisma\?\{label:premiumCopy\.prisma,href:'\/detroid'/);
 assert.match(home,/data\.canViewTeam&&data\.organizationId/);
 assert.match(home,/encodeURIComponent\(data\.organizationId\)/);
});
test('Premium sections keep actual content, translations, and screen reader semantics',()=>{
 for(const l of ['es','en','pt','fr'])assert.match(home,new RegExp('\\b'+l+':\\{badge:'));
 assert.match(home,/aria-labelledby="premium-overview-title"/);
 assert.match(home,/className=\{hub\.premiumQuick\}/);
 assert.match(home,/aria-label=\{premiumCopy\.quick\}/);
 assert.match(home,/role="img" aria-label=\{percent===null/);
 assert.match(home,/className=\{hub\.activityList\}/);
 assert.match(home,/className=\{hub\.prismaPanel\}/);
 for(const anchor of home.match(/<Link\\b[^>]*>/g)??[]) assert.match(anchor,/prefetch=\{false\}/);
});

test('Only the learner home gets the glass enhancement and retains accessibility',()=>{
 assert.match(styles,/\.home\[data-premium-glass="inicio"\]/);
 assert.match(styles,/backdrop-filter:blur\(12px\)/);
 assert.match(styles,/--glass-surface:color-mix/);
 assert.match(styles,/@media\(max-width:420px\)/);
 assert.match(styles, /pointer:coarse/);
 assert.match(styles, /prefers-reduced-motion:reduce/);
 assert.match(styles, /prefers-contrast:more/);
 assert.match(styles, /forced-colors:active/);
 assert.match(styles, /data-glass-effects="opaque"/);
 assert.doesNotMatch(styles,/\bzoom\s*:/);
});
