import test from 'node:test';
import assert from 'node:assert/strict';
import {boardActionFixture as fixture,boardKinds} from './helpers/attendance-board-action-fixture.mjs';
function dialogs(t){const old=globalThis.window;let confirms=0,prompts=0,consent=true,answer='Existing rejection reason';
 globalThis.window={confirm:()=>{confirms++;return consent;},prompt:()=>{prompts++;return answer;}};
 t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old;});
 return{confirms:()=>confirms,prompts:()=>prompts,consent:x=>{consent=x;},answer:x=>{answer=x;}};
}
for(const kind of boardKinds){
 test(kind+': duplicate pre-commit events issue one request and preserve feedback/payload',async t=>{
  const d=dialogs(t),x=fixture(kind);x.prepare();const submit=x.handler(),p=submit();await submit();await x.handler()();
  assert.equal(x.calls.length,1);assert.equal(x.button().props.disabled,true);
  const expected={
   ExceptionsBoard:{type:'POST',args:['/api/v1/exceptions/resolve-batch',{organizationId:'organization-fixture',ids:['exception-other'],resolution:'EXCUSED',comment:undefined}]},
   CorrectionReview:{type:'POST',args:['/api/v1/punches/correction-request/correction-fixture/review',{organizationId:'organization-fixture',decision:'APPROVE',comment:undefined}]},
   PeriodLock:{type:'POST',args:['/api/v1/payroll-periods/period-fixture/lock',{organizationId:'organization-fixture',overrideReason:undefined}]},
   PeriodForm:{type:'ACTION',args:['organization-fixture','2026-11-01','2026-11-15','2026-11-16']},
  };assert.deepEqual(x.calls[0],expected[kind]);assert.equal(d.confirms(),kind==='PeriodLock'?1:0);
  x.resolve(0,x.success());await p;assert.equal(x.refreshes(),kind==='PeriodForm'?0:1);
  if(kind!=='ExceptionsBoard')assert.equal(x.button().props.disabled,false);
  assert.match(x.html(),kind==='ExceptionsBoard'?/1 de 1 resueltas/:kind==='PeriodLock'?/Periodo cerrado y exportado/:kind==='PeriodForm'?/Periodo creado/:/Aprobar/);
  if(kind==='PeriodLock')assert.match(x.html(),/Descargar CSV/);
  if(kind==='PeriodForm')assert.ok(x.nodes(n=>n.type==='input').every(n=>n.props.value===''));
 });
 test(kind+': API/action error preserves inputs and permits retry',async t=>{
  dialogs(t);const x=fixture(kind);x.prepare();
  const fields=()=>x.nodes(n=>n.type==='input'||n.type==='select').map(n=>({value:n.props.value,checked:n.props.checked}));
  const before=fields();const p=x.handler()();x.resolve(0,x.failure());await p;assert.deepEqual(fields(),before);
  assert.equal(x.button().props.disabled,false);assert.equal(x.refreshes(),0);
  assert.match(x.html(),kind==='PeriodForm'?/Existing action error/:/Existing error: FORBIDDEN/);
  const q=x.handler()();assert.equal(x.calls.length,2);assert.deepEqual(x.calls[1],x.calls[0]);x.resolve(1,x.success());await q;
 });
 test(kind+': unexpected rejection releases gate and busy state',async t=>{
  dialogs(t);const x=fixture(kind);x.prepare();const p=x.handler()();x.reject(0);await assert.rejects(p,/SYNTHETIC_FAILURE/);
  assert.equal(x.button().props.disabled,false);const q=x.handler()();assert.equal(x.calls.length,2);x.resolve(1,x.failure());await q;
 });
}
test('correction approval/rejection share gate and cancelled rejection releases it',async t=>{
 const d=dialogs(t),x=fixture('CorrectionReview');d.answer(null);await x.button(1).props.onClick();assert.equal(x.calls.length,0);
 d.answer('Existing rejection reason');const p=x.button(1).props.onClick();await x.button().props.onClick();await x.button(1).props.onClick();
 assert.equal(d.prompts(),2);assert.equal(x.calls.length,1);assert.equal(x.calls[0].args[1].comment,'Existing rejection reason');
 x.resolve(0,x.success());await p;
});
test('period closure requires existing confirmation and preserves pending-items detail on resume',async t=>{
 const d=dialogs(t),x=fixture('PeriodLock',{resume:true});d.consent(false);await x.handler()();assert.equal(x.calls.length,0);
 assert.match(x.html(),/Reintentar exportación/);d.consent(true);const p=x.handler()();
 x.resolve(0,{ok:false,code:'PENDING_ITEMS',data:{pendingExceptions:2,unsignedEmployees:3}});await p;
 assert.match(x.html(),/2 anomalías pendientes y 3 empleados sin aprobar/);assert.equal(x.button().props.disabled,false);
});
