import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Menú apunta a páginas nuevas y novedades',()=>{const h=read('app/components/public-footer.tsx');for(const r of ['"/como-funciona"','"/ruta"','"/programas"','"/news"'])assert.ok(h.includes(r),r);assert.doesNotMatch(read('app/components/public-header.tsx')+h,/\/\#como-funciona|\/\#ruta/);});
test('Inicio ya no muestra la antigua ruta obligatoria de quince niveles técnicos',()=>{const h=read('app/(public)/page.tsx');assert.ok(h.includes('href="/ruta"'));assert.ok(h.includes('href="/como-funciona"'));assert.doesNotMatch(h,/Niveles 1 a 10|Niveles 11 a 15/);});
test('Nueve programas anclados en la guía y el currículo',()=>{const g=read('lib/public-program-guide.ts');const p=JSON.parse(read('lib/position-curricula/published.json'));assert.equal(p.length,9);for(const row of p)assert.ok(g.includes(row.key+':'),row.key);});
test('Novedades fechadas y diferenciadas de pendientes',()=>{const n=read('lib/release-notes.ts');assert.ok(n.includes('2026-10-21'));assert.ok(n.includes('permisos'));});
test('CTA distingue la descarga Android directa de la publicación pendiente en Google Play',()=>{
 const r=read('lib/product-roadmap.ts');
 assert.ok(r.includes('APK Android oficial disponible por descarga directa en /descargas.'));
 assert.ok(r.includes('La publicación en Google Play sigue pendiente y no tiene fecha confirmada.'));
 assert.doesNotMatch(r,/Google Play (?:ya )?disponible/);
});
