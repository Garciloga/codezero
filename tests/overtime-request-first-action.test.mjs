import test from 'node:test';
import assert from 'node:assert/strict';
import {overtimeRequestFixture as fixture,findOvertime} from './helpers/overtime-request-fixture.mjs';
const event={preventDefault(){}};

test('pre-commit submit events and subsequent renders share one synchronous POST gate',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({requests:[]}));
 const x=fixture();x.change('textarea','Valid request reason');const submit=x.handler();
 const first=submit(event);await submit(event);await x.submit();
 assert.equal(x.posts.length,1);
 const {url,body}=x.posts[0];assert.equal(url,'/api/v1/overtime/requests');
 assert.equal(body.organizationId,'organization-fixture');assert.equal(body.minutes,60);assert.equal(body.reason,'Valid request reason');
 assert.match(body.workDate,/^\d{4}-\d{2}-\d{2}$/);assert.match(body.idempotencyKey,/^[0-9a-f-]{36}$/);
 const button=findOvertime(x.render(),n=>n.type==='button');assert.equal(button.props.disabled,true);assert.equal(button.props.children,'Enviando…');
 x.resolve(0);await first;
 assert.equal(findOvertime(x.render(),n=>n.type==='button').props.disabled,false);
 assert.match(x.html(),/Solicitud enviada al inbox del responsable/);
 assert.equal(findOvertime(x.render(),n=>n.type==='textarea').props.value,'');
});

test('API rejection preserves reason and notice and permits explicit retry with a fresh key',async()=>{
 const x=fixture();x.change('textarea','Keep this reason');
 const a=x.submit();x.resolve(0,{ok:false,code:'FORBIDDEN',data:{detail:'Existing detail'}});await a;
 assert.match(x.html(),/Existing detail/);assert.equal(findOvertime(x.render(),n=>n.type==='textarea').props.value,'Keep this reason');
 const b=x.submit();assert.equal(x.posts.length,2);assert.notEqual(x.posts[0].body.idempotencyKey,x.posts[1].body.idempotencyKey);
 x.resolve(1,{ok:false,code:'NETWORK'});await b;assert.match(x.html(),/Existing error: NETWORK/);
});

test('invalid minutes do not acquire the gate or POST, and correction can submit',async()=>{
 const x=fixture();
 for(const hours of ['0','13','not-a-number']){x.hours(hours);await x.submit();assert.equal(x.posts.length,0);assert.match(x.html(),/Solicita entre 1 minuto y 12 horas/);}
 x.hours('0.25');const p=x.submit();assert.equal(x.posts[0].body.minutes,15);
 x.resolve(0,{ok:false,code:'NETWORK'});await p;
});

test('unexpected promise rejection releases both busy feedback and gate',async()=>{
 const x=fixture();const p=x.submit();x.reject(0);await assert.rejects(p,/SYNTHETIC_FAILURE/);
 assert.equal(findOvertime(x.render(),n=>n.type==='button').props.disabled,false);
 const retry=x.submit();assert.equal(x.posts.length,2);x.resolve(1,{ok:false,code:'NETWORK'});await retry;
});

test('approved success keeps existing notice and refreshes the same private list',async t=>{
 const reads=[];t.mock.method(globalThis,'fetch',async(url,options)=>{reads.push({url,options});return Response.json({requests:[]});});
 const x=fixture();const p=x.submit();x.resolve(0,{ok:true,data:{status:'APPROVED'}});await p;
 assert.match(x.html(),/Solicitud autorizada según el flujo configurado/);
 assert.deepEqual(reads,[{url:'/api/v1/overtime/requests?organizationId=organization-fixture',options:{cache:'no-store'}}]);
});
