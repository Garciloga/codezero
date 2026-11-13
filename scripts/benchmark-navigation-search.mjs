import {performance} from 'node:perf_hooks';
import {indexNavigation, searchNavigation} from '../lib/navigation-search.mjs';

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
const measurements = [];
for (const size of [100, 1000, 10000]) {
  const groups = [{title: 'Formación', items: Array.from({length: size}, (_, i) => [`Acción ${i}`, `/learn/${i}`])}];
  const destinations = groups.flatMap(g => g.items.map(([label, href]) => ({label, href, category: g.title})));
  const index = indexNavigation(groups);
  const queries = ['accion', 'formacion', String(size - 1), 'missing'];
  const before = query => {
    const search = normalize(query.trim());
    return destinations.filter(item => !search || normalize(item.label + ' ' + item.category).includes(search)).slice(0, 10);
  };
  const after = query => searchNavigation(index, query);
  const measure = run => {
    for (let i = 0; i < 100; i++) run(queries[i % queries.length]);
    const samples = [];
    for (let sample = 0; sample < 7; sample++) {
      const start = performance.now();
      for (let i = 0; i < 400; i++) run(queries[i % queries.length]);
      samples.push((performance.now() - start) / 400);
    }
    return samples.sort((a, b) => a - b)[3];
  };
  measurements.push({destinations: size, beforeMedianMsPerQuery: measure(before), afterMedianMsPerQuery: measure(after)});
}
console.log(JSON.stringify({runtime: process.version, samples: 7, queriesPerSample: 400,
  scope: 'Synthetic CPU benchmark; excludes index construction, React, network and browser Web Vitals', measurements}, null, 2));
