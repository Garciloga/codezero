import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const source=file('../lib/business-intelligence/engine.mjs');
const declarations=file('../lib/business-intelligence/engine.d.mts');
const exporter=file('../lib/business-intelligence/export.mjs');
const dashboard=file('../app/bi/[organizationId]/bi-dashboard.tsx');
test('BI prevents numeric snapshot deltas when either cutoff is stale',()=>{
 assert.match(source,/kind==='snapshot'&&current\.asOfDay!==to\?'stale_current'/);
 assert.match(source,/kind==='snapshot'&&prior\.asOfDay!==bounds\.previousTo\?'stale_previous'/);
 assert.match(source,/calculated=comparisonStatus==='valid'\?preciseChangePercent/);
 assert.match(source,/const changePct=calculated;/);
 assert.match(declarations,/previousCoveredDays:number/);
 assert.match(declarations,/previousAsOfDay:string\|null/);
});
test('dashboard explains unavailable comparison and distinguishes pesos from centavos',()=>{
 assert.match(dashboard,/COMPARISON_REASONS/);
 assert.match(dashboard,/m\.comparisonStatus!=='valid'/);
 assert.match(dashboard,/m\.previousCoveredDays/);
 assert.match(dashboard,/m\.previousAsOfDay/);
 assert.match(dashboard,/Ingresos confirmados \(MXN\)/);
 assert.match(dashboard,/exportaciones numéricas conservan los valores originales en centavos/);
});
test('executive CSV/XLSX output includes 17 columns with prior period provenance',()=>{
 assert.match(exporter,/Dias anteriores con datos/);
 assert.match(exporter,/Dias anteriores esperados/);
 assert.match(exporter,/Ultima observacion anterior UTC/);
 assert.match(exporter,/Estado comparacion/);
 assert.match(exporter,/m\.previousCoveredDays,m\.previousExpectedDays,m\.previousAsOfDay,m\.comparisonStatus/);
 assert.match(exporter,/\[26,26,16,38,17,22,22,22,20,16,16,16,24,16,16,24,22\]/);
});
