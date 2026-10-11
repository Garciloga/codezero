import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('dashboard career map only links when route enabled and never prefetches private RSC',()=>{
 const source=readFileSync(new URL('../app/dashboard/page.tsx',import.meta.url),'utf8');
 assert.match(source,/roleTrainingEnabled\(\)\s*&&\s*<Link prefetch=\{false\} className="btn secondary" href="\/role-training\/career-map"/);
});
