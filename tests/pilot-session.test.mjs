import test from 'node:test';
import assert from 'node:assert/strict';
import {endSession} from '../lib/end-session.mjs';
import {refreshSession} from '../lib/refresh-session.mjs';

test('logout succeeds only when the provider confirms it',async()=>{
  assert.equal(await endSession(async()=>({auth:{signOut:async()=>({error:null})}})),true);
  assert.equal(await endSession(async()=>({auth:{signOut:async()=>({error:{message:'private provider error'}})}})),false);
  assert.equal(await endSession(async()=>{throw new Error('network');}),false);
});

test('refresh sends rotated and deleted cookies to this request and browser without losing path headers',async()=>{
  const jar=new Map([['sb-qa-auth-token.0','old'],['locale','es']]);
  const request={headers:new Headers({cookie:'sb-qa-auth-token.0=old; locale=es'}),nextUrl:{pathname:'/profile'},cookies:{
    getAll:()=>[...jar].map(([name,value])=>({name,value})),
    set:(name,value)=>jar.set(name,value),
    toString:()=>[...jar].map(([name,value])=>name+'='+value).join('; ')
  }};
  const next=({request})=>({forwarded:request.headers,headers:new Headers(),cookies:{values:new Map(),set(name,value,options){this.values.set(name,{value,options});}}});
  let calls=0;
  const make=(url,key,options)=>{
    assert.equal(url,'https://qa.invalid');
    assert.equal(key,'public-key');
    return {auth:{getUser:async()=>{
      calls++;
      assert.equal(options.cookies.getAll()[0].value,'old');
      options.cookies.setAll([{name:'sb-qa-auth-token.0',value:'rotated',options:{httpOnly:false,path:'/'}}],{'Vary':'Cookie'});
      options.cookies.setAll([{name:'sb-qa-auth-token.1',value:'',options:{maxAge:0,path:'/'}}]);
      return {data:{user:{id:'fictional'}},error:null};
    }}};
  };
  const response=await refreshSession(request,next,make,'https://qa.invalid','public-key');
  assert.equal(calls,1);
  assert.equal(response.forwarded.get('x-garciloga-path'),'/profile');
  assert.match(response.forwarded.get('cookie'),/sb-qa-auth-token.0=rotated/);
  assert.match(response.forwarded.get('cookie'),/locale=es/);
  assert.equal(response.cookies.values.get('sb-qa-auth-token.0').value,'rotated');
  assert.equal(response.cookies.values.get('sb-qa-auth-token.1').options.maxAge,0);
  assert.equal(response.headers.get('vary'),'Cookie');
  assert.match(response.headers.get('cache-control'),/private, no-store/);
});

test('refresh failures remain failures rather than returning a verified session',async()=>{
  await assert.rejects(refreshSession({headers:new Headers(),nextUrl:{pathname:'/profile'},cookies:{getAll:()=>[]}},()=>({headers:new Headers()}),()=>({auth:{getUser:async()=>{throw new Error('offline')}}}),'https://qa.invalid','public-key'),/offline/);
});
