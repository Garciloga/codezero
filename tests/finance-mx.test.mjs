import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const source=fs.readFileSync(new URL('../lib/finance-mx.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports','require',compiled)(mod,mod.exports,createRequire(import.meta.url));
const {computeEntry,financeSummary}=mod.exports;
const entry=(overrides={})=>computeEntry({operation_date:'2026-10-11',kind:'expense',description:'Servicios profesionales',amount_net:1000,iva_rate:.16,iva_creditable:true,retention_code:'professional_general',...overrides});
test('honorarios a persona fisica: retenciones sobre base e IVA',()=>{
 const e=entry();assert.equal(e.iva_amount,160);assert.equal(e.withheld_isr,100);assert.equal(e.withheld_iva,106.67);
});
test('RESICO persona fisica: tasa de retencion ISR 1.25%',()=>assert.equal(entry({retention_code:'professional_resico'}).withheld_isr,12.5));
test('una venta nunca dispara retenciones de proveedor',()=>{
 assert.throws(()=>entry({kind:'income',retention_code:'professional_resico'}));
 const e=entry({kind:'income',retention_code:'none',iva_creditable:false});
 assert.equal(e.withheld_isr,0);assert.equal(e.withheld_iva,0);
});
test('IVA e ISR se presentan por separado',()=>{
 const e=entry(),sales=entry({kind:'income',retention_code:'none',iva_creditable:false,amount_net:3000});
 const s=financeSummary([e,sales]);assert.equal(s.revenue,3000);assert.equal(s.costs,1000);
 assert.equal(s.ivaTransferred,480);assert.equal(s.ivaCreditableCandidate,160);
 assert.equal(s.ivaBalanceIndicative,320);assert.equal(s.estimatedCorporateAnnualIsrOnSimplifiedMargin,600);
 assert.equal(s.isrWithheldForSuppliers,100);assert.equal(s.ivaWithheldForSuppliers,106.67);
});
test('ignora movimientos anulados',()=>assert.equal(financeSummary([{...entry(),status:'void'}]).entriesCount,0));
