import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const source=fs.readFileSync(new URL('../lib/finance-export.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function('module','exports','require',compiled)(mod,mod.exports,createRequire(import.meta.url));
const {buildFinanceCsv,validExportRequest,nextFinanceMonth}=mod.exports;
test('exports only fixed whitelisted datasets and valid accounting months',()=>{
 assert.equal(validExportRequest('entries','2026-10'),true);
 assert.equal(validExportRequest('admin_audit_log','2026-10'),false);
 assert.equal(validExportRequest('entries','2026-13'),false);
 assert.equal(validExportRequest('entries','1900-01'),false);
 assert.equal(nextFinanceMonth('2026-12'),'2027-01-01');
});
test('CSV quotes and neutralizes spreadsheet formula injection and line breaks',()=>{
 const csv=buildFinanceCsv('entries',[{operation_date:'2026-10-13',description:' =HYPERLINK("bad")\r\nInjected',amount_net:100}]);
 assert.ok(csv.includes(String.fromCharCode(34,39)+' =HYPERLINK(')); assert.ok(csv.includes('""bad""'));
 assert.match(csv,/^\uFEFFoperation_date,kind,description,/);
 assert.ok(!csv.includes('bad\r\nInjected'));
});
test('CSV header follows fixed columns; user keys are never exported',()=>{
 const csv=buildFinanceCsv('obligations',[{description:'Standard',secret_customer_token:'NEVER_EXPORT'}]);
 assert.ok(!csv.includes('secret_customer_token'));assert.ok(!csv.includes('NEVER_EXPORT'));
});
test('CSV text leading minus is neutralized',()=>{
 assert.ok(buildFinanceCsv('obligations',[{counterparty:'-10+1'}]).includes('"\'-10+1"'));
});
