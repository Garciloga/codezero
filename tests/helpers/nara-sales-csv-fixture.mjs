import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {loadTs} from './load-typescript.mjs';
import {evidenceId,accountId,targetMetadata} from './nara-sales-evidence-fixture.mjs';

/** Actual route, CSV serializer and SDK; fake auth/rate limit and HTTP only. */
export function naraSalesCsvFixture({file='app/api/admin/nara-sales/export/route.ts',entries=1201,apiCap=100,
  targetAt=entries,archived=false,staff=true,role='owner',support=false,allowed=true,
  countOverride=n=>n,mutate=rows=>rows,failLater=false,notes,contactEmail=targetMetadata.contact_email}={}){
  const requests=[],transferred=[],rates=[],stats={admins:0,metadataEntries:0};
  const account={id:accountId,name:'=Synthetic, "Company"',stage:'lead',source:'outbound',next_step:'Review only',
    crm_contacts:[{id:evidenceId(900003),full_name:'+Synthetic person',email:contactEmail,phone:null}]};
  const data=notes??Array.from({length:entries},(_,i)=>({id:evidenceId(i+1),account_id:accountId,
    created_at:new Date(Date.UTC(2026,10,13)-i*1000).toISOString(),metadata:i+1===targetAt?{...targetMetadata}:
      {contact_email:'unused'+i+'@fixture.example',department:'Unused department',source_url:'https://example.com/unused'}}));
  const client=createClient('https://example.supabase.co','validation-placeholder',{
    auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,options)=>{
      const url=new URL(String(input)),q=url.searchParams,table=url.pathname.split('/').at(-1);
      requests.push(url);assert.equal(options.method,'GET');
      const withCount=rows=>Response.json(rows,{headers:new Headers(options.headers).get('prefer')?.includes('count=exact')?{'Content-Range':rows.length?`0-${rows.length-1}/${rows.length}`:'*/0'}:{}});
      if(table==='crm_outbound_account_archives')return withCount(archived?[{account_id:accountId,archived_at:'2026-11-01T00:00:00Z'}]:[]);
      if(table==='crm_accounts'){assert.equal(q.get('source'),'eq.outbound');return withCount([account]);}
      assert.equal(table,'crm_activities');assert.equal(q.get('account_id'),'in.('+accountId+')');
      const from=Number(q.get('offset')??0),limit=Number(q.get('limit'));
      if(from>0&&failLater)return Response.json({message:'synthetic error'},{status:503});
      const orders=q.get('order').split(',').map(s=>s.split('.'));
      const all=data.filter(row=>row.account_id===accountId).sort((a,b)=>{
        for(const [field,direction]of orders){if(a[field]!==b[field])return(a[field]>b[field]?1:-1)*(direction==='asc'?1:-1);}return 0;
      });
      const rows=mutate(all.slice(from,from+Math.min(limit,apiCap)),url),columns=q.get('select').split(',');
      assert.ok(columns.every(c=>['id','account_id','metadata'].includes(c)));
      const wantsCount=Boolean(new Headers(options.headers).get('prefer')?.includes('count=exact')),count=countOverride(all.length,url);
      transferred.push({from,rows:rows.length,wantsCount});
      return Response.json(rows.map(row=>Object.fromEntries(columns.map(c=>[c,row[c]]))),{
        headers:wantsCount&&count!==null?{'Content-Range':rows.length?`${from}-${from+rows.length-1}/${count}`:`*/${count}`}:{},
      });
    }},
  });
  const GET=loadTs(file,{
    '../../../../../lib/admin':{createAdminSupabase:()=>{stats.admins++;return client;}},
    '../../../../../lib/operations-server':{operationsStaff:async()=>staff?{user:{id:evidenceId(900004)},profile:{role}}:null},
    '../../../../../lib/support-session':{supportSession:async()=>support},
    '../../../../../lib/rate-limit':{consumeRateLimit:async(...args)=>{rates.push(args);return{allowed};}},
    '../../../../../lib/crm-csv':loadTs('lib/crm-csv.ts'),
  }).GET;
  const originalSet=Map.prototype.set;
  Map.prototype.set=function(key,value){
    if(typeof key==='string'&&key.startsWith(accountId+'|')&&value&&typeof value==='object'&&'department'in value&&'url'in value)stats.metadataEntries++;
    return originalSet.call(this,key,value);
  };
  return{requests,transferred,rates,stats,read:(view='todas')=>GET(new Request('https://fixture.invalid/api/admin/nara-sales/export?vista='+view)),
    dispose:()=>{Map.prototype.set=originalSet;}};
}
