import test from 'node:test';
import assert from 'node:assert/strict';
import {runIntegratedDiagnostics} from '../scripts/lib/nara-integrated-diagnostics-v41.mjs';
const result=runIntegratedDiagnostics();
for(const {name,passed} of result.checks)test(name,()=>assert.equal(passed,true));
