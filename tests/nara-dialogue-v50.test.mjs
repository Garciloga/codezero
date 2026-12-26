import test from 'node:test';import assert from 'node:assert/strict';import {evaluateDialogue} from '../scripts/lib/nara-dialogue-diagnostics-v50.mjs';
const r=evaluateDialogue();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
