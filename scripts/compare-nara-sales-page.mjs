import assert from 'node:assert/strict';
import {naraSalesPageFixture} from '../tests/helpers/nara-sales-page-fixture.mjs';
const file = process.argv[2];
if (!file) throw Error('Usage: node scripts/compare-nara-sales-page.mjs <baseline-page.tsx>');
const scenarios = [{name:'small',accounts:1,archives:1}, {name:'empty',accounts:0,archives:401},
  ...['activas','archivadas'].flatMap(vista => ['todos','prioritarios','direccion','rh','operaciones','sin_candidato'].map(filtro => ({name:vista+'-'+filtro,params:{vista,filtro}}))),
  {name:'last-page',params:{pagina:'99999'}}, {name:'second-page',params:{pagina:'2'}}];
for (const {name,params={},...options} of scenarios) {
  const before = naraSalesPageFixture({...options,file}), after = naraSalesPageFixture(options);
  assert.equal(await after.render(params), await before.render(params));
  const queries = x => x.calls.map(({round,...q}) => JSON.stringify(q)).sort();
  assert.deepEqual(queries(after), queries(before));
  console.log(JSON.stringify({scenario:name,queriesBefore:before.calls.length,queriesAfter:after.calls.length,
    roundsBefore:before.stats.rounds,roundsAfter:after.stats.rounds,sameHTML:true,sameQueries:true,
    scope:'mock database and discrete scheduling barriers; not latency or field Web Vitals'}));
}
