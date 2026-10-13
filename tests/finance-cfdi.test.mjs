import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const content=fs.readFileSync(new URL('../lib/finance-cfdi.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function('module','exports','require',compiled)(mod,mod.exports,createRequire(import.meta.url));
const {validateFiscalReceiver,reviewCfdiEvidence}=mod.exports;
const receiver={rfc:'XAXX010101000',legalName:'PUBLICO EN GENERAL',postalCode:'06000',taxRegime:'616',cfdiUse:'S01'};
const sample={uuid:'550e8400-e29b-41d4-a716-446655440000',issuerRfc:'ABC010203AA1',receiver,
 issuedOn:'2026-10-13',currency:'MXN',subtotalMinor:10000,taxMinor:1600,totalMinor:11600,externalVerification:'unverified'};
test('collects a minimum fiscal receiver profile only',()=>{
 assert.equal(validateFiscalReceiver(receiver).valid,true);
 assert.ok(validateFiscalReceiver({...receiver,postalCode:'ABC'}).issues.includes('POSTAL_CODE'));
 assert.ok(validateFiscalReceiver({...receiver,taxRegime:''}).issues.includes('TAX_REGIME'));
});
test('does not confuse a Stripe receipt or unchecked UUID with CFDI issued by SAT',()=>{
 const r=reviewCfdiEvidence(sample);assert.equal(r.syntacticallyValid,true);
 assert.equal(r.requiresOfficialSATVerification,true);assert.equal(r.certifiedByThisFunction,false);
 assert.equal(r.mayIssueFiscalDocument,false);
});
test('even a SAT verified flag is not independent verification',()=>{
 const r=reviewCfdiEvidence({...sample,externalVerification:'sat_verified'});
 assert.equal(r.certifiedByThisFunction,false);
});
test('checks amounts and date but never assumes correct tax from a flat rate',()=>{
 assert.ok(reviewCfdiEvidence({...sample,totalMinor:11599}).issues.includes('TOTAL_MISMATCH'));
 assert.ok(reviewCfdiEvidence({...sample,issuedOn:'2026-02-29'}).issues.includes('DATE'));
 assert.ok(reviewCfdiEvidence({...sample,receiver:{...receiver,rfc:'INVALID'}}).issues.includes('RFC_FORMAT'));
});
