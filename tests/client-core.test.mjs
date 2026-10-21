import test from 'node:test';
import assert from 'node:assert/strict';
import {clientPage,clientHealth,parseContinuity,CLIENT_DATA_CONTRACT} from '../lib/client-core.ts';
test('customer pagination rejects hostile and non-integer values',()=>{
 for(const v of ['NaN','Infinity','-1','0','2.5',null])assert.equal(clientPage(v),1);
 assert.equal(clientPage('3'),3);assert.equal(clientPage('999999'),100000);
});
test('health respects suspension and expiration before open alerts',()=>{
 const d={active:true,contract_active:true,valid_until:'2027-01-01',seats:5,used:3,alerts:0},now=Date.parse('2026-10-21');
 assert.equal(clientHealth(d,now),'Sin alertas');assert.equal(clientHealth({...d,alerts:1},now),'Requiere seguimiento');
 assert.equal(clientHealth({...d,used:6},now),'Revisar cupo');assert.equal(clientHealth({...d,valid_until:'2026-01-01'},now),'Revisar contrato');
 assert.equal(clientHealth({...d,active:false,alerts:5},now),'Suspendida');
});
test('continuity requires different owner and backup and meaningful evidence',()=>{
 const f=new FormData();Object.entries({title:'Alta de colaboradores',area:'onboarding',owner_id:'owner',backup_id:'backup',procedure:'Verificar contrato y acceso antes de asignar trabajo.',competencies:'Identidad y permisos',decisions:'Verificar cupo\nConfirmar responsable\nRevisar acceso',rubric:'Tres accesos correctos y ninguna elevación de permisos.'}).forEach(([k,v])=>f.set(k,v));
 assert.equal(parseContinuity(f)?.decisions.length,3);f.set('backup_id','owner');assert.equal(parseContinuity(f),null);
 f.set('backup_id','backup');f.set('decisions','');assert.equal(parseContinuity(f),null);
 f.set('decisions','Revisar');f.set('area','untrusted');assert.equal(parseContinuity(f),null);
});
test('contract separates sales contacts from authenticated memberships',()=>{
 assert.equal(new Set(CLIENT_DATA_CONTRACT.map(x=>x.table)).size,12);
 assert.ok(CLIENT_DATA_CONTRACT.find(x=>x.table==='crm_contacts').purpose.includes('nunca concede acceso'));
});
