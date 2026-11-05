import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';

function fixture(kind,{role='admin',category='privacidad'}={}) {
 const calls=[];
 const prefix='../../../../../../lib/';
 const admin={
  from(table){
   assert.equal(table,'support_tickets');
   return {
    select(){return this;},
    eq(){return this;},
    maybeSingle:async()=>({data:category?{id:7,category}:null,error:null}),
    single:async()=>({data:{user_id:null,updated_at:null},error:null})
   };
  },
  rpc:async(name,args)=>{calls.push({name,args});return {data:true,error:null};}
 };
 const mocks={
  'next/server':{NextResponse:{json:Response.json,redirect:Response.redirect}},
  [prefix+'supabase-server']:{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:{id:'qa-admin'}}})}})},
  [prefix+'admin']:{createAdminSupabase:()=>admin,requireAdmin:async()=>({role,status:'active'})},
  [prefix+'security']:{isTrustedBrowserRequest:()=>true},
  [prefix+'rate-limit']:{consumeRateLimit:async()=>({allowed:true})},
  [prefix+'bounded-form']:{boundedForm:async req=>req.formData(),FORM_LIMIT_BYTES:16384},
  [prefix+'support-action-idempotency.mjs']:{prepareSupportReplay:()=>{throw Error('not used');}},
  [prefix+'operation-observability']:{observeOperation:(_name,fn)=>fn},
  [prefix+'notification-email-server']:{queueNotificationEmail:async()=>{}},
 };
 const path=kind==='action'
  ?'app/api/admin/support/tickets/action/route.ts'
  :'app/api/admin/support/tickets/update/route.ts';
 const {POST}=loadTs(path,mocks);
 function request(){
  process.env.CODEZERO_ENVIRONMENT=kind==='action'?'sandbox':'production';
  process.env.GARCILOGA_SUPPORT_OPERATOR_DESK=kind==='action'?'1':'0';
  const form=new FormData();
  form.set('ticket_id','7');
  if(kind==='action'){
   form.set('action','priority');form.set('priority','normal');
  }else{
   form.set('status','open');form.set('priority','normal');form.set('reply','');
  }
  return new Request('https://garciloga.test/api/admin/support/tickets/'+kind,{
   method:'POST',body:form,headers:{Origin:'https://garciloga.test'}
  });
 }
 return {POST,request,calls};
}

test('sandbox support action blocks nonowner admin from modifying ARCO ticket',async()=>{
 const x=fixture('action');const response=await x.POST(x.request());
 assert.equal(response.status,404);
 assert.equal(x.calls.length,0);
});

test('production support mutation blocks nonowner admin before the privileged RPC',async()=>{
 const x=fixture('update');const response=await x.POST(x.request());
 assert.equal(response.status,404);
 assert.equal(x.calls.length,0);
});

test('owner may still process their restricted privacy ticket',async()=>{
 const x=fixture('action',{role:'owner'});const response=await x.POST(x.request());
 assert.equal(response.status,303);
 assert.equal(x.calls.length,1);
 assert.equal(x.calls[0].name,'support_operator_action');
});

test('regular administrative support remains functional for non-privacy cases',async()=>{
 const x=fixture('update',{category:'tecnico'});const response=await x.POST(x.request());
 assert.equal(response.status,303);
 assert.equal(x.calls.length,1);
 assert.equal(x.calls[0].name,'mutate_support_ticket');
});

test('unknown ticket never triggers a privileged mutation',async()=>{
 const x=fixture('update',{category:null});const response=await x.POST(x.request());
 assert.equal(response.status,404);
 assert.equal(x.calls.length,0);
});
