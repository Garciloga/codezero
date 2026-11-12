import test from 'node:test';
import assert from 'node:assert/strict';
import {naraSalesPageFixture} from './helpers/nara-sales-page-fixture.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('archives run alongside accounts and their dependent evidence batches without changing scope', async () => {
  const x = naraSalesPageFixture(), html = await x.render();
  assert.equal(x.calls.length, 8); assert.equal(x.stats.rounds, 5);
  assert.deepEqual(x.events, ['staff','support','admin']);
  assert.equal(x.calls[0].table, 'crm_accounts'); assert.equal(x.calls[1].table, 'crm_outbound_account_archives');
  assert.equal(x.calls[0].round, x.calls[1].round);
  const accounts = x.calls.filter(q => q.table === 'crm_accounts'), evidence = x.calls.filter(q => q.table === 'crm_activities');
  assert.ok(evidence[0].round > accounts.at(-1).round);
  assert.deepEqual(accounts.map(q => q.range), [[0,199],[200,399]]);
  assert.ok(accounts.every(q => q.columns === 'id,name,stage,source,next_step,crm_contacts(id,full_name,email,phone)' && q.filters.some(f => f.column === 'source' && f.value === 'outbound')));
  assert.deepEqual(evidence.map(q => q.filters[0].value.length), [100,100,1]);
  assert.ok(evidence.every(q => q.columns === 'id,account_id,metadata' && q.count === 'exact' && q.range[1] === 4999));
  assert.equal(new Set(evidence.flatMap(q => q.filters[0].value)).size, 201);
  assert.doesNotMatch(html, /Inbound excluded/); assert.match(html, /Activas \(191\)/); assert.match(html, /Archivadas \(10\)/);
});

test('missing staff, other roles and support sessions never create an admin client or start reads', async () => {
  for (const options of [{staff: false}, {role: 'admin'}, {role: 'manager'}, {support: true}]) {
    const x = naraSalesPageFixture(options);
    await assert.rejects(x.render(), /NOT_FOUND/); assert.equal(x.stats.admins, 0); assert.equal(x.calls.length, 0);
  }
});

test('empty accounts skip evidence; views, filters and page bounds keep their current behavior', async () => {
  const empty = naraSalesPageFixture({accounts: 0});
  assert.match(await empty.render(), /No hay empresas en esta vista/); assert.equal(empty.calls.length, 4); assert.equal(empty.stats.rounds, 3);
  for (const params of [{filtro: 'direccion'}, {filtro: 'rh'}, {filtro: 'operaciones'}, {filtro: 'sin_candidato'},
    {vista: 'archivadas'}, {filtro: 'not-a-filter', pagina: '99999'}, {pagina: '-1'}]) {
    const html = await naraSalesPageFixture().render(params);
    assert.match(html, /Nara Sales/); assert.doesNotMatch(html, /Inbound excluded/);
    assert.ok((html.match(/<details /g) ?? []).length <= 30);
  }
});

test('every data-source error rejects the whole page with its original error code', async () => {
  for (const [errorTable, code] of [['crm_accounts','READ'], ['crm_outbound_account_archives','ARCHIVE'], ['crm_activities','EVIDENCE']]) {
    const x = naraSalesPageFixture({errorTable});
    await assert.rejects(x.render(), new RegExp('NARA_SALES_' + code + '_UNAVAILABLE'));
  }
});

test('after a failure, held peer pages may settle but future page/batch reads stop', async () => {
  for (const errorTable of ['crm_accounts','crm_outbound_account_archives','crm_activities']) {
    let release; const held = new Promise(resolve => {release = resolve;});
    const x = naraSalesPageFixture({errorTable, archives: 1001, hold: q => {
      if (errorTable === 'crm_accounts' && q.table === 'crm_outbound_account_archives') return held;
      if (errorTable === 'crm_outbound_account_archives' && q.table === 'crm_accounts') return held;
      if (errorTable === 'crm_activities' && q.table === 'crm_outbound_account_archives' && q.range[0] === 400) return held;
    }});
    try {await assert.rejects(x.render());} finally {release();}
    await tick(); await tick();
    assert.equal(x.calls.length, errorTable === 'crm_activities' ? 6 : 2);
  }
});

test('the existing conservative 10,000-row account and archive ceilings remain errors', async () => {
  for (const [options, code, table] of [[{accounts:10000,archives:0},'ACCOUNT','crm_accounts'], [{accounts:0,archives:10000},'ARCHIVE','crm_outbound_account_archives']]) {
    const x = naraSalesPageFixture(options);
    await assert.rejects(x.render(), new RegExp('NARA_SALES_' + code + '_LIMIT'));
    const reads = x.calls.filter(q => q.table === table);
    assert.equal(reads.length, 50); assert.deepEqual(reads.at(-1).range, [9800,9999]);
    assert.ok(x.calls.every(q => q.table !== 'crm_activities'));
  }
});
