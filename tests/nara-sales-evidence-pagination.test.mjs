import test from 'node:test';
import assert from 'node:assert/strict';
import {naraSalesEvidenceFixture, evidenceId, accountId, otherAccountId, targetMetadata} from './helpers/nara-sales-evidence-fixture.mjs';

test('evidence beyond 1,000 rows is recovered within the existing preview cap and retains scoped GETs', async () => {
  const x = naraSalesEvidenceFixture(), html = await x.render();
  assert.match(html, /Dirección general/); assert.match(html, /nara-sales__priority--high/);
  assert.deepEqual(x.transferred.map(p => p.rows), [1000,201]);
  assert.deepEqual(x.transferred.map(p => p.from), [0,1000]);
  assert.deepEqual(x.transferred.map(p => p.wantsCount), [true,false]);
  for (const q of x.requests.filter(u => u.pathname.endsWith('/crm_activities')).map(u => u.searchParams)) {
    assert.equal(q.get('order'), 'created_at.desc,id.desc'); assert.equal(q.get('account_id'), 'in.(' + accountId + ')');
    assert.equal(q.get('select'), 'id,account_id,metadata');
  }
  assert.deepEqual(x.requests.filter(u=>u.pathname.endsWith('/crm_activities')).map(u=>u.searchParams.get('limit')),['5000','4000']);
});

test('short API pages advance by actual rows received without skipping the target evidence', async () => {
  const x = naraSalesEvidenceFixture({apiCap: 100}), html = await x.render();
  assert.match(html, /Dirección general/); assert.equal(x.transferred.length, 13);
  assert.deepEqual(x.transferred.map(p => p.from), Array.from({length:13},(_,i)=>i*100));
  assert.equal(x.transferred.reduce((n,p)=>n+p.rows,0),1201);
});

test('the 5,000-row intentional preview cap remains: older records are not fetched', async () => {
  for (const targetAt of [5000,5001]) {
    const x = naraSalesEvidenceFixture({entries:6000,targetAt}), html = await x.render();
    assert.equal(x.transferred.reduce((n,p)=>n+p.rows,0),5000); assert.equal(x.transferred.length,5);
    assert.equal(/Dirección general/.test(html),targetAt===5000);
    assert.ok(x.transferred.every(p=>p.from<5000));
  }
});

test('missing/contradictory counts, empty later pages and repeated IDs fail the whole page', async () => {
  for (const options of [{countOverride:()=>null},{countOverride:()=>-1},{countOverride:()=>0},
    {mutate:(rows,url)=>Number(url.searchParams.get('offset')??0)>0?[]:rows},
    {mutate:(rows,url)=>Number(url.searchParams.get('offset')??0)>0?rows.map((row,i)=>({...row,id:evidenceId(i+1)})):rows}]) {
    await assert.rejects(naraSalesEvidenceFixture(options).render(),/NARA_SALES_EVIDENCE_UNAVAILABLE/);
  }
});

test('a later HTTP error never renders a panel using partial evidence', async () => {
  const x = naraSalesEvidenceFixture({failLater:true});
  await assert.rejects(x.render(),/NARA_SALES_EVIDENCE_UNAVAILABLE/);
});

test('timestamp ties use descending ID, legacy email metadata still works and foreign accounts stay excluded', async () => {
  const x = naraSalesEvidenceFixture({notes:[
    {id:evidenceId(1),account_id:accountId,created_at:'2026-11-12T00:00:00Z',metadata:{...targetMetadata,department:'Operaciones'}},
    {id:evidenceId(2),account_id:accountId,created_at:'2026-11-12T00:00:00Z',metadata:{email:targetMetadata.contact_email,department:'Dirección general'}},
    {id:evidenceId(3),account_id:otherAccountId,created_at:'2026-11-13T00:00:00Z',metadata:{...targetMetadata,department:'Foreign excluded'}},
  ]});
  const html = await x.render(); assert.match(html,/Dirección general · Área anotada/); assert.doesNotMatch(html,/Foreign excluded|Operaciones · Área anotada/);
  assert.equal(x.transferred[0].rows,2);
});

test('empty evidence remains a valid unclassified view without extra tail requests', async () => {
  const x = naraSalesEvidenceFixture({entries:0}), html = await x.render();
  assert.match(html,/nara-sales__priority--low/); assert.equal(x.transferred.length,1); assert.equal(x.transferred[0].rows,0);
});

test('archive failure stops subsequent evidence pages after the in-flight page settles', async () => {
  let releasePage, started;
  const heldPage = new Promise(resolve=>{releasePage=resolve;}), evidenceStarted = new Promise(resolve=>{started=resolve;});
  const x = naraSalesEvidenceFixture({archiveError:true,hold: async url=>{
    if(url.pathname.endsWith('/crm_outbound_account_archives'))await evidenceStarted;
    if(url.pathname.endsWith('/crm_activities')){started();await heldPage;}
  }});
  try {await assert.rejects(x.render(),/NARA_SALES_ARCHIVE_UNAVAILABLE/);} finally {releasePage();}
  await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(x.requests.filter(url=>url.pathname.endsWith('/crm_activities')).length,1);
});
