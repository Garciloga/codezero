import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
import * as modules from '../../lib/support-modules.mjs';
import * as planHistory from '../../lib/p0/support-ticket-history.mjs';
export const actor='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const flags=['CODEZERO_ENVIRONMENT','GARCILOGA_SUPPORT_CUSTOMER_STATE','GARCILOGA_SUPPORT_OPERATOR_DESK','GARCILOGA_P0_TICKET_HISTORY'];
export function supportTicketLoadFixture({kind='detail',file,user=true,id='37',sandbox=false,locale='es',
  status='waiting_user',errorSource=null,hold=async()=>{}}={}){
  const calls=[],localeCalls=[],events=[],childProps=[],stats={rounds:0,auth:0,clients:0,uuids:0};
  const pending=[];let scheduled=false;
  const wait=operation=>{
    operation.round=stats.rounds+1;
    return new Promise(resolve=>{
      pending.push(resolve);if(!scheduled){scheduled=true;setImmediate(()=>{stats.rounds++;scheduled=false;pending.splice(0).forEach(done=>done());});}
    }).then(()=>hold(operation));
  };
  const profiles=[{id:actor,full_name:'Synthetic account',plan_name:'pro'},{id:other,full_name:'Foreign account',plan_name:'starter'}];
  const tickets=[{id:37,user_id:actor,subject:'Own support case',description:'Own description',category:'cuenta',affected_module:'account',
    evidence_path:'private/fixture.webp',priority:'normal',status,created_at:'2026-11-13T00:00:00Z',updated_at:'2026-11-13T01:00:00Z',plan_at_creation:'starter'},
    {id:38,user_id:other,subject:'Foreign support case',description:'Foreign description',status:'open',created_at:'2026-11-12T00:00:00Z'}];
  const messages=[{id:1,ticket_id:37,sender_role:'user',body:'Own question',created_at:'2026-11-13T00:01:00Z'},
    {id:2,ticket_id:37,sender_role:'admin',body:'Own support answer',created_at:'2026-11-13T00:02:00Z'},
    {id:3,ticket_id:38,sender_role:'user',body:'Foreign support message',created_at:'2026-11-13T00:01:00Z'}];
  const history=[{id:5,ticket_id:37,is_public:true,event_type:'priority_changed',previous_value:'normal',new_value:'high',created_at:'2026-11-13T00:03:00Z'},
    {id:6,ticket_id:37,is_public:false,event_type:'note',new_value:'Internal note hidden',created_at:'2026-11-13T00:04:00Z'}];
  const client=createClient('https://example.supabase.co','validation-placeholder',{
    auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,options)=>{
      const url=new URL(String(input)),q=url.searchParams,table=url.pathname.split('/').at(-1),columns=q.get('select').split(',');
      assert.equal(options.method,'GET');const source=table==='support_tickets'?(columns.includes('plan_at_creation')?'snapshot':kind==='list'?'tickets':'ticket'):table;
      const operation={table,source,url};calls.push(operation);events.push(source);await wait(operation);
      if(source===errorSource)return Response.json({message:'synthetic unavailable'},{status:400});
      let rows=[...(table==='profiles'?profiles:table==='support_tickets'?tickets:table==='support_ticket_messages'?messages:history)];
      // Model session visibility for the sandbox event table; actual policies
      // are checked separately in the existing local Postgres tests.
      if(table==='support_ticket_events')rows=rows.filter(row=>row.is_public);
      for(const column of['id','user_id','ticket_id'])if(q.has(column)){
        const filter=q.get(column);assert.ok(filter.startsWith('eq.'));rows=rows.filter(row=>String(row[column])===filter.slice(3));
      }
      const orders=q.get('order')?.split(',').map(s=>s.split('.'))??[];
      rows.sort((a,b)=>{for(const[field,direction]of orders){if(a[field]!==b[field])return(a[field]>b[field]?1:-1)*(direction==='asc'?1:-1);}return 0;});
      rows=rows.slice(0,Number(q.get('limit')??Infinity));
      return Response.json(rows.map(row=>Object.fromEntries(columns.map(column=>[column,row[column]]))));
    }},
  });
  client.auth.getUser=async()=>{stats.auth++;events.push('auth');return{data:{user:user?{id:actor,email:'actor@fixture.example'}:null},error:null};};
  const prefix=kind==='list'?'../../../lib/':'../../../../lib/';
  const componentPrefix=kind==='list'?'../../components/':'../../../components/';
  const mocks={
    [prefix+'supabase-server']:{createServerSupabase:async()=>{stats.clients++;return client;}},
    'next/navigation':{redirect:()=>{throw Error('REDIRECT');},notFound:()=>{throw Error('NOT_FOUND');}},
    'next/link':({children,prefetch,...props})=>createElement('a',props,children),
    'node:crypto':{randomUUID:()=>{stats.uuids++;return '00000000-0000-4000-8000-000000000001';}},
    [componentPrefix+'localization/server']:({children})=>children,
  };
  if(kind==='list')Object.assign(mocks,{
    '../../design-system/tokens.css':{},'../../design-system/app-components.css':{},
    '../../components/nara-ticket-fields':props=>{childProps.push(props);return createElement('div',{'data-nara-ticket-user':props.userId});},
    [prefix+'support-modules.mjs']:modules,
  });
  else Object.assign(mocks,{
    [componentPrefix+'localization/date']:({value})=>createElement('time',null,value),
    [prefix+'localization/server']:{localeContext:async()=>{const operation={source:'locale'};localeCalls.push(operation);events.push('locale');await wait(operation);return{locale};}},
    [prefix+'localization/support-ops-copy']:loadTs('lib/localization/support-ops-copy.ts'),
    [prefix+'p0/support-ticket-history.mjs']:planHistory,
    [prefix+'support-modules.mjs']:modules,
  });
  const Page=loadTs(file??(kind==='list'?'app/help/tickets/page.tsx':'app/help/tickets/[id]/page.tsx'),mocks).default;
  return{calls,localeCalls,events,childProps,stats,render:async(search={})=>{
    const before=Object.fromEntries(flags.map(name=>[name,process.env[name]]));
    process.env.CODEZERO_ENVIRONMENT=sandbox?'sandbox':'production';for(const name of flags.slice(1))process.env[name]='1';
    try{return renderToStaticMarkup(await Page({params:Promise.resolve({id}),searchParams:Promise.resolve(search)}));}
    finally{for(const name of flags){if(before[name]===undefined)delete process.env[name];else process.env[name]=before[name];}}
  }};
}

