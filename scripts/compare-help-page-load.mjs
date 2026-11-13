import assert from 'node:assert/strict';
import {helpPageFixture} from '../tests/helpers/help-page-fixture.mjs';
const [file]=process.argv.slice(2);
if(!file)throw Error('Usage: node scripts/compare-help-page-load.mjs <baseline-page.tsx>');
for(const options of [{enabled:false},{enabled:true},{enabled:true,user:null},{enabled:true,q:'billing'},
  {enabled:true,q:'Pregunta 2'},{enabled:true,ticketError:true},{enabled:true,faqError:true},
  {enabled:false,faqError:true}]){
  const before=helpPageFixture({...options,file}),after=helpPageFixture(options);
  assert.equal(await after.render(options.enabled,options.q),await before.render(options.enabled,options.q));
  const queries=x=>x.calls.map(call=>JSON.stringify(call)).sort();
  assert.deepEqual(queries(after),queries(before));assert.deepEqual(after.nara,before.nara);
  assert.equal(after.translations(),before.translations());assert.equal(after.stats.auth,before.stats.auth);
  console.log(JSON.stringify({options,roundsBefore:before.stats.rounds,roundsAfter:after.stats.rounds,
    queries:after.calls.length,sameHTML:true,sameQueries:true,sameNaraProps:true,
    scope:'mock query/helper scheduling; locale and translator modeled independently, not production latency'}));
}
