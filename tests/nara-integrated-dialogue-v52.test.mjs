import test from 'node:test';import assert from 'node:assert/strict';import {evaluateIntegratedDialogue} from '../scripts/lib/nara-integrated-dialogue-diagnostics-v52.mjs';
const r=evaluateIntegratedDialogue();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
