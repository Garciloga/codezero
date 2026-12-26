import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../lib/business-intelligence/source.ts',import.meta.url),'utf8');
const transport=readFileSync(new URL('../lib/business-intelligence/transport.mjs',import.meta.url),'utf8');
const types=readFileSync(new URL('../lib/business-intelligence/transport.d.mts',import.meta.url),'utf8');
test('live PostgREST query asks for exact authorized row count on the same filtered view',()=>{
 assert.match(source,/\.from\('organization_bi_daily_v1'\)/);
 assert.match(source,/\.select\('organization_id,day,segment,metric,value',\{count:'exact'\}\)/);
 assert.match(source,/\.eq\('organization_id',organizationId\)/);
 assert.match(source,/\.gte\('day',bounds.previousFrom\)\.lte\('day',query.to\)/);
 assert.match(source,/return \{rows:data,count\}/);
 assert.match(source,/organizationId,\{requireCount:true\}/);
});
test('read transport fails closed for changes, missing rows, duplicates and request budget',()=>{
 for(const key of ['BI_SOURCE_CHANGED','BI_INCOMPLETE_PAGE','BI_COUNT_REQUIRED','BI_PAGE_LIMIT_EXCEEDED','BI_PAGE_ORDER_VIOLATION','BI_ROW_LIMIT_EXCEEDED']){
  assert.ok(transport.includes(key),'Missing guard: '+key);
 }
 assert.match(transport,/const seen=new Set\(\)/);
 assert.match(transport,/if\(all.length===expectedTotal\)return all/);
 assert.match(types,/requireCount\?:boolean/);
 assert.match(types,/maxPages\?:number/);
});
