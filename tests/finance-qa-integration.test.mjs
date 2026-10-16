import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../app/internal/finance/page.tsx',import.meta.url),'utf8');
const planning=readFileSync(new URL('../app/internal/finance/planning/page.tsx',import.meta.url),'utf8');
const cfg=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
test('finance QA integration preserves entry and payment idempotency keys',()=>{
 assert.match(page,/name="request_key" value=\{randomUUID\(\)\}/);
 assert.match(planning,/name="request_key" value=\{randomUUID\(\)\}/);
});
test('finance ledgers and forecast summaries aggregate all fetched rows',()=>{
 assert.match(page,/financeSummary\(data as FinanceEntry\[\]\)/);
 assert.match(planning,/cashPlanning\(data as Obligation\[\],today\)/);
 for(const content of [page,planning]){
  assert.match(content,/loadCompleteFinanceRows/);
  assert.match(content,/\.range\(from,to\)/);
  assert.match(content,/\.order\('id',/);
  assert.match(content,/mexicoCityDate\(\)/);
  assert.doesNotMatch(content,/\.limit\(501\)/);
 }
 assert.equal(cfg.git.deploymentEnabled['gpt-work/qa-finance-integrated-runtime-20261015'],false);
});
