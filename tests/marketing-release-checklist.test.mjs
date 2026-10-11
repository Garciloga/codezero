import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('release handoff includes mission, vision and marketing synchronization without false publication',()=>{
 const d=fs.readFileSync('docs/operations/deployment-quota-report-20261011.md','utf8');
 const m=fs.readFileSync('docs/marketing/garciloga-product-truth-20261011.md','utf8');
 for(const required of ['Impulsar el crecimiento profesional de las personas','Construir una plataforma educativa donde cualquier persona','portada','Notion','Marketing','READY','ES/EN/PT/FR'])assert.ok(d.includes(required),required);
 assert.match(m,/Borrador privado PR #42/);assert.match(m,/no ofrecer comercialmente como terminado/);
 assert.match(m,/después de cada despliegue/);
});
