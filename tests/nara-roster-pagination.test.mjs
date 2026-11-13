import test from 'node:test';
import assert from 'node:assert/strict';
import {naraRosterFixture} from './helpers/nara-roster-fixture.mjs';

test('page completes company/archive rosters under a 37-row API cap and keeps visible paging',async()=>{
  const x=naraRosterFixture(),html=await x.read();
  assert.match(html,/Activas \(100\)/);assert.match(html,/Archivadas \(105\)/);assert.match(html,/<strong>205<\/strong>/);
  assert.equal((html.match(/<details /g)??[]).length,30);
  for(const[table,n]of[['crm_accounts',6],['crm_outbound_account_archives',3]]){
    const pages=x.transferred.filter(p=>p.table===table);assert.equal(pages.length,n);
    assert.deepEqual(pages.map(p=>p.from),Array.from({length:n},(_,i)=>i*37));
    assert.deepEqual(pages.map(p=>p.wantsCount),[true,...Array(n-1).fill(false)]);
  }
  const archived=await naraRosterFixture().read({vista:'archivadas',pagina:'9999'});assert.match(archived,/105 empresas archivadas/);assert.match(archived,/Página 4 de 4/);
});

test('CSV completes both rosters and exports every selected contact once, preserving view filtering',async()=>{
  for(const[vista,n]of[['todas',205],['activas',100],['archivadas',105]]){
    const x=naraRosterFixture({kind:'csv'}),response=await x.read({vista});assert.equal(response.status,200);
    const csv=await response.text(),lines=csv.trim().split('\r\n');assert.equal(lines.length,n+1);
    assert.equal(new Set(lines.slice(1).map(line=>line.split(',')[0])).size,n);
    assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
    assert.deepEqual(x.transferred.filter(p=>p.table==='crm_accounts').map(p=>p.from),[0,37,74,111,148,185]);
  }
});

test('CSV waits for the current batch evidence before requesting another company page',async()=>{
  let release,started;const held=new Promise(resolve=>{release=resolve;}),seen=new Promise(resolve=>{started=resolve;});
  let first=true;
  const x=naraRosterFixture({kind:'csv',archives:0,hold:async url=>{
    if(first&&url.pathname.endsWith('/crm_activities')){first=false;started();await held;}
  }});
  const result=x.read();await seen;
  assert.equal(x.requests.filter(u=>u.pathname.endsWith('/crm_accounts')).length,1);
  release();assert.equal((await result).status,200);
});

test('missing/count-invalid, empty/repeated later pages and query errors fail closed for either roster',async()=>{
  for(const kind of['page','csv'])for(const table of['crm_accounts','crm_outbound_account_archives']){
    const matches=url=>url.pathname.endsWith('/'+table),later=url=>matches(url)&&Number(url.searchParams.get('offset')??0)>0;
    for(const options of[
      {countOverride:(n,url)=>matches(url)?null:n},
      {countOverride:(n,url)=>matches(url)?0:n},
      {mutate:(rows,url)=>later(url)?[]:rows},
      {mutate:(rows,url)=>later(url)?rows.map((row,i)=>({...row,[table==='crm_accounts'?'id':'account_id']:'00000000-0000-4000-8000-'+String(table==='crm_accounts'?205-i:i+1).padStart(12,'0')})):rows},
      {fail:later},
    ]){
      const x=naraRosterFixture({kind,...options});
      if(kind==='page')await assert.rejects(x.read(),/NARA_SALES_(READ|ARCHIVE)_UNAVAILABLE/);
      else{const r=await x.read();assert.equal(r.status,503);assert.equal(r.headers.get('content-disposition'),null);assert.doesNotMatch(await r.text(),/Synthetic person/);}
    }
  }
});

test('10,000-company/archive ceilings reject on first counts and never start evidence',async()=>{
  for(const kind of['page','csv'])for(const[accounts,archives]of[[10000,0],[0,10000]]){
    const x=naraRosterFixture({kind,accounts,archives,apiCap:1000});
    if(kind==='page')await assert.rejects(x.read(),/NARA_SALES_(ACCOUNT|ARCHIVE)_LIMIT/);
    else assert.equal((await x.read()).status,503);
    const table=accounts?'crm_accounts':'crm_outbound_account_archives';
    assert.equal(x.requests.filter(u=>u.pathname.endsWith('/'+table)).length,1);
    assert.ok(x.requests.every(u=>!u.pathname.endsWith('/crm_activities')));
  }
});
