import test from 'node:test';
import assert from 'node:assert/strict';
import {createNaraCaseSummary} from '../lib/nara-case-summary.mjs';
import {createNaraTicketDraft,parseNaraTicketDraft} from '../lib/nara-ticket-draft.mjs';
const user='00000000-0000-4000-8000-000000000001',now=1793343600000;

test('Nara summarizes all user messages without inventing additional details',()=>{
  const turns=['  La APK no abre  ',' Intenté entrar a Garciloga ','Aparece una pantalla en blanco'];
  const summary=createNaraCaseSummary(turns);
  assert.equal(summary.question,'La APK no abre');
  assert.deepEqual(summary.details,['Intenté entrar a Garciloga','Aparece una pantalla en blanco']);
  assert.deepEqual(summary.routing,{category:'tecnico',affectedModule:'android',label:'Android'});
  assert.equal(Object.isFrozen(summary),true);
  assert.equal(Object.isFrozen(summary.details),true);
  assert.deepEqual(turns,['  La APK no abre  ',' Intenté entrar a Garciloga ','Aparece una pantalla en blanco']);
});
test('Summary preview and submitted draft carry exactly the same issue context',()=>{
  const summary=createNaraCaseSummary(['Mi factura no aparece','Quería revisar mi pago','Muestra un error']);
  const saved=createNaraTicketDraft(user,summary.question,now,{
    details:[...summary.details],
    category:summary.routing?.category??null,
    affectedModule:summary.routing?.affectedModule??null
  });
  const parsed=parseNaraTicketDraft(saved,user,now);
  assert.equal(parsed.category,'facturacion');
  assert.equal(parsed.affectedModule,'billing');
  for(const turn of [summary.question,...summary.details])assert.ok(parsed.description.includes(turn));
});
test('An ambiguous issue never gains invented company, user or routing identifiers',()=>{
  const summary=createNaraCaseSummary(['Algo no funciona']);
  assert.equal(summary.routing,null);
  assert.deepEqual(Object.keys(summary).sort(),['details','question','routing']);
  const raw=createNaraTicketDraft(user,summary.question,now,{details:[...summary.details],category:null,affectedModule:null});
  const parsed=parseNaraTicketDraft(raw,user,now);
  assert.equal(parsed.category,null);
  assert.equal(parsed.affectedModule,null);
  assert.ok(!('organizationId' in parsed));
});
test('Empty, overly long and excessive input cannot create a preview',()=>{
  for(const turns of [[],[''],[' ','OK'],['x'.repeat(281)],['a','b','c','d','e'],['a',123]]){
    assert.equal(createNaraCaseSummary(turns),null);
  }
});
test('Editing an earlier message drops downstream context instead of preserving stale conclusions',()=>{
  const original=['Prisma no carga','Intentaba abrir la simulación','Muestra pantalla blanca'];
  const correction=['Tengo un problema de facturación'];
  assert.equal(createNaraCaseSummary(original).routing?.label,'Prisma');
  assert.equal(createNaraCaseSummary(correction).routing?.label,'Facturación');
});
