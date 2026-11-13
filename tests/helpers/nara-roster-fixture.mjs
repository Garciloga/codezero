import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
import {evidenceId as id} from './nara-sales-evidence-fixture.mjs';

/** Actual page/route and SDK, synthetic records and mocked HTTP/auth only. */
export function naraRosterFixture({kind='page',file,readerFile='lib/bounded-offset-rows.ts',accounts=205,archives=105,
  apiCap=37,countOverride=n=>n,mutate=rows=>rows,fail=()=>false,hold=async()=>{}}={}){
  const requests=[],transferred=[];
  const people=Array.from({length:accounts},(_,i)=>({id:id(i+1),name:'Synthetic company '+String(i+1).padStart(5,'0'),
    source:'outbound',stage:'lead',next_step:null,created_at:'2026-11-13T00:00:00Z',
    crm_contacts:[{id:id(i+100001),full_name:'Synthetic person '+i,email:'person'+i+'@fixture.example',phone:null}]}));
  const archiveRows=Array.from({length:archives},(_,i)=>({account_id:id(i+1),archived_at:'2026-11-01T00:00:00Z'}));
  const client=createClient('https://example.supabase.co','validation-placeholder',{
    auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,options)=>{
      const url=new URL(String(input)),q=url.searchParams,table=url.pathname.split('/').at(-1);
      assert.equal(options.method,'GET');requests.push(url);await hold(url);
      if(fail(url))return Response.json({message:'synthetic query failure'},{status:400});
      let rows;
      if(table==='crm_accounts'){assert.equal(q.get('source'),'eq.outbound');rows=[...people];}
      else if(table==='crm_outbound_account_archives')rows=[...archiveRows];
      else{
        assert.equal(table,'crm_activities');const ids=q.get('account_id');assert.ok(ids?.startsWith('in.('));
        const group=ids.slice(4,-1).split(',');assert.ok(group.length<=100);assert.ok(group.every(value=>people.some(p=>p.id===value)));
        rows=[];
      }
      const total=rows.length,order=q.get('order').split(',').map(value=>value.split('.'));
      rows.sort((a,b)=>{for(const[field,direction]of order){if(a[field]!==b[field])return(a[field]>b[field]?1:-1)*(direction==='asc'?1:-1);}return 0;});
      const from=Number(q.get('offset')??0),limit=Number(q.get('limit'));
      rows=mutate(rows.slice(from,from+Math.min(limit,table==='crm_activities'?5000:apiCap)),url);
      const count=countOverride(total,url),wantsCount=Boolean(new Headers(options.headers).get('prefer')?.includes('count=exact'));
      transferred.push({table,from,rows:rows.length,wantsCount});
      return Response.json(rows,{headers:wantsCount&&count!==null?{'Content-Range':rows.length?`${from}-${from+rows.length-1}/${count}`:`*/${count}`}:{}});
    }},
  });
  const prefix=kind==='page'?'../../../lib/':'../../../../../lib/';
  const mocks={
    [prefix+'admin']:{createAdminSupabase:()=>client},
    [prefix+'operations-server']:{operationsStaff:async()=>({user:{id:id(900001)},profile:{role:'owner'}})},
    [prefix+'support-session']:{supportSession:async()=>false},
    [prefix+'bounded-offset-rows']:loadTs(readerFile),
  };
  if(kind==='page')Object.assign(mocks,{
    'next/link':({children,prefetch,...props})=>createElement('a',props,children),
    'next/navigation':{notFound:()=>{throw Error('NOT_FOUND');}},'./nara-sales.css':{},
    [prefix+'nara/sales/contact-role-suggestions']:loadTs('lib/nara/sales/contact-role-suggestions.ts'),
    [prefix+'nara/sales/review-queue']:loadTs('lib/nara/sales/review-queue.ts'),
  });
  else Object.assign(mocks,{[prefix+'rate-limit']:{consumeRateLimit:async()=>({allowed:true})},[prefix+'crm-csv']:loadTs('lib/crm-csv.ts')});
  const module=loadTs(file??(kind==='page'?'app/admin/nara-sales/page.tsx':'app/api/admin/nara-sales/export/route.ts'),mocks);
  return{requests,transferred,read:async(params={})=>kind==='page'
    ?renderToStaticMarkup(await module.default({searchParams:Promise.resolve(params)}))
    :module.GET(new Request('https://fixture.invalid/api/admin/nara-sales/export?vista='+(params.vista??'todas')))};
}
