import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {usageGuides} from '../lib/public-usage-guides.ts';

/**
 * AGENTS.md rule: no new screen ships without its guide in lib/usage-guides.
 * Every first-level route under app/ must be classified in docs/nara/usage-guide-routes.json.
 */
const root=fileURLToPath(new URL('..',import.meta.url));
const manifest=JSON.parse(readFileSync(join(root,'docs/nara/usage-guide-routes.json'),'utf8'));
const slugs=new Set(usageGuides.map(g=>g.slug));
const IGNORED=new Set(['api','components','design-system','(public)']);

function hasPage(dir){
 for(const entry of readdirSync(dir)){
  const full=join(dir,entry);
  if(entry==='page.tsx')return true;
  if(statSync(full).isDirectory()&&hasPage(full))return true;
 }
 return false;
}
const routes=(base)=>readdirSync(base).filter(name=>{
 const full=join(base,name);
 return statSync(full).isDirectory()&&!IGNORED.has(name)&&hasPage(full);
}).sort();

test('every app route is classified: guide, justified exemption or backlog',()=>{
 const known=new Set([...Object.keys(manifest.guided),...Object.keys(manifest.exempt),...manifest.backlog]);
 const unclassified=routes(join(root,'app')).filter(r=>!known.has(r));
 assert.deepEqual(unclassified,[],`New screen(s) without a usage guide: ${unclassified.join(', ')}. `+
  'Write the guide in lib/usage-guides/ and add the route to "guided" in docs/nara/usage-guide-routes.json.');
});

test('the manifest has no stale or duplicated entries',()=>{
 const present=new Set(routes(join(root,'app')));
 const all=[...Object.keys(manifest.guided),...Object.keys(manifest.exempt),...manifest.backlog];
 assert.equal(new Set(all).size,all.length,'a route appears in two sections');
 assert.deepEqual(all.filter(r=>!present.has(r)),[],'entries for routes that no longer exist');
 for(const [route,reason] of Object.entries(manifest.exempt))assert.ok(reason.length>=20,`exempt ${route} needs a real reason`);
});

test('guided routes point to existing guides and public pages are classified',()=>{
 for(const [route,slug] of Object.entries(manifest.guided))assert.ok(slugs.has(slug),`${route} → missing guide ${slug}`);
 for(const [route,slug] of Object.entries(manifest.guidedSubroutes??{})){
  assert.ok(slugs.has(slug),`${route} → missing guide ${slug}`);
  assert.ok(route.includes('/')&&statSync(join(root,'app',route,'page.tsx')).isFile(),`stale subroute ${route}`);
 }
 const publicRoutes=readdirSync(join(root,'app/(public)')).filter(n=>statSync(join(root,'app/(public)',n)).isDirectory()&&hasPage(join(root,'app/(public)',n)));
 assert.deepEqual(publicRoutes.filter(r=>!(r in manifest.public)),[],'public page not classified');
 for(const [route,value] of Object.entries(manifest.public)){
  if(typeof value==='string')assert.ok(slugs.has(value),`${route} → missing guide ${value}`);
  else assert.ok(value.exempt&&value.exempt.length>=20);
 }
});

test('AGENTS.md states the guide-per-feature rule',()=>{
 const agents=readFileSync(join(root,'AGENTS.md'),'utf8');
 assert.match(agents,/Guías de uso de Nara/);
 assert.match(agents,/lib\/usage-guides/);
 assert.match(agents,/usage-guide-routes\.json/);
});
