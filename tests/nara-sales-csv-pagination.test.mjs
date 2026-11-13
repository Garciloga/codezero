import test from 'node:test';
import assert from 'node:assert/strict';
import {naraSalesCsvFixture} from './helpers/nara-sales-csv-fixture.mjs';
import {accountId,evidenceId,targetMetadata} from './helpers/nara-sales-evidence-fixture.mjs';

test('CSV retrieves evidence after short API pages and stores only observable contact references',async t=>{
  const x=naraSalesCsvFixture();t.after(x.dispose);const response=await x.read();
  assert.equal(response.status,200);const text=await response.text();assert.match(text,/Dirección general/);
  assert.match(text,/https:\/\/example.com\/research/);assert.equal(x.transferred.length,13);
  assert.deepEqual(x.transferred.map(p=>p.from),Array.from({length:13},(_,i)=>i*100));
  assert.equal(x.transferred.reduce((n,p)=>n+p.rows,0),1201);assert.equal(x.stats.metadataEntries,1);
  assert.deepEqual(x.transferred.map(p=>p.wantsCount),[true,...Array(12).fill(false)]);
  for(const url of x.requests.filter(u=>u.pathname.endsWith('/crm_activities'))){
    assert.equal(url.searchParams.get('account_id'),'in.('+accountId+')');
    assert.equal(url.searchParams.get('select'),'id,account_id,metadata');assert.equal(url.searchParams.get('order'),'created_at.desc,id.desc');
  }
});

test('owner/support/rate guards precede all data and invalid views retain status 400',async()=>{
  for(const[options,status]of[[{staff:false},404],[{role:'admin'},404],[{support:true},404],[{allowed:false},429]]){
    const x=naraSalesCsvFixture(options);try{assert.equal((await x.read()).status,status);assert.equal(x.requests.length,0);assert.equal(x.stats.admins,0);}finally{x.dispose();}
  }
  const x=naraSalesCsvFixture();try{assert.equal((await x.read('invalid')).status,400);assert.equal(x.requests.length,0);
    assert.equal(x.rates[0][1],10);assert.equal(x.rates[0][2],3600);}finally{x.dispose();}
});

test('CSV keeps private headers, formula escaping, BOM, view filtering and filename conventions',async()=>{
  for(const archived of[false,true]){
    for(const view of['todas','activas','archivadas']){
      const x=naraSalesCsvFixture({entries:1,archived});try{
        const r=await x.read(view);assert.equal(r.status,200);
        assert.equal(r.headers.get('cache-control'),'private, no-store, max-age=0');
        assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('content-security-policy'),"default-src 'none'");
        assert.match(r.headers.get('content-disposition'),new RegExp('garciloga_nara_sales_contactos_'+view+'\\.csv'));
        const bytes=new Uint8Array(await r.clone().arrayBuffer());assert.deepEqual([...bytes.slice(0,3)],[239,187,191]);
        const text=await r.text(),visible=view==='todas'||(archived?view==='archivadas':view==='activas');
        assert.equal(text.includes('Synthetic person'),visible);
        if(visible){assert.ok(text.includes("'"+'=Synthetic, ""Company""'));assert.ok(text.includes("'+Synthetic person"));}
      }finally{x.dispose();}
    }
  }
});

test('the original exact 10,000-row evidence boundary still rejects, now on the first count',async()=>{
  for(const entries of[10000,10001]){
    const x=naraSalesCsvFixture({entries,apiCap:500});try{
      const r=await x.read();assert.equal(r.status,503);assert.equal(r.headers.get('content-disposition'),null);
      assert.equal(x.transferred.length,1);assert.equal(x.stats.metadataEntries,0);
      assert.equal(await r.text(),'No se pudo exportar la cartera completa.');
    }finally{x.dispose();}
  }
});

test('missing counts, empty/repeated later pages and HTTP failures never return a partial CSV',async()=>{
  for(const options of[{countOverride:()=>null},{countOverride:()=>-1},{countOverride:()=>0},
    {mutate:(rows,u)=>Number(u.searchParams.get('offset')??0)>0?[]:rows},
    {mutate:(rows,u)=>Number(u.searchParams.get('offset')??0)>0?rows.map((row,i)=>({...row,id:evidenceId(i+1)})):rows},
    {failLater:true}]){
    const x=naraSalesCsvFixture(options);try{const r=await x.read();assert.equal(r.status,503);
      assert.equal(r.headers.get('content-disposition'),null);assert.doesNotMatch(await r.text(),/Synthetic person|Dirección general/);
    }finally{x.dispose();}
  }
});

test('latest timestamp/ID wins and legacy email metadata remains supported',async t=>{
  const x=naraSalesCsvFixture({notes:[
    {id:evidenceId(1),account_id:accountId,created_at:'2026-11-13',metadata:{...targetMetadata,department:'Older department'}},
    {id:evidenceId(2),account_id:accountId,created_at:'2026-11-13',metadata:{email:targetMetadata.contact_email.toUpperCase(),department:'Latest department',source_url:'javascript:invalid'}},
  ]});t.after(x.dispose);const r=await x.read(),text=await r.text();assert.equal(r.status,200);
  assert.match(text,/Latest department/);assert.doesNotMatch(text,/Older department|javascript:invalid|https:\/\/example.com\/research/);
});
