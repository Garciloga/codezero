import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const dashboard=readFileSync(new URL('../app/bi/[organizationId]/bi-dashboard.tsx',import.meta.url),'utf8');
const styles=readFileSync(new URL('../app/bi/[organizationId]/bi-dashboard.module.css',import.meta.url),'utf8');
const server=readFileSync(new URL('../app/bi/[organizationId]/page.tsx',import.meta.url),'utf8');
test('chart has an alternate complete daily table bound to chosen measure',()=>{
 assert.match(dashboard,/Consultar datos de la tendencia en tabla/);
 assert.match(dashboard,/report\.trend\.map\(row=>/);
 assert.match(dashboard,/display\(row\.values\[metric\],metric\)/);
 assert.match(dashboard,/row\.adoptionRatePct===null\?'Sin datos'/);
 assert.match(dashboard,/className=\{styles\.seriesDetail\}/);
});
test('accessible tables expose captions and row/column headers',()=>{
 assert.match(dashboard,/<caption>Serie diaria/);
 assert.match(dashboard,/<caption>Indicadores por segmento/);
 assert.ok((dashboard.match(/scope="col"/g)??[]).length>=4);
 assert.ok((dashboard.match(/scope="row"/g)??[]).length>=2);
 assert.match(styles,/prefers-reduced-motion:reduce/);
});
test('alternate table only sees sanitized summary, not raw observations',()=>{
 assert.match(server,/\{observations:\s*_serverOnlyRows,\.\.\.summary\}=report/);
 assert.match(server,/<BIDashboard report=\{summary\}/);
 assert.doesNotMatch(dashboard,/report\.observations/);
 assert.match(dashboard,/\(simulated\|\|report\.segments\.length>0\)&&<details/);
});
