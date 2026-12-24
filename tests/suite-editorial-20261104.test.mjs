import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('suite marketing communicates Talent without a jobs board',()=>{
 const suite=read('lib/public-suite.ts');
 assert.match(suite,/id: 'talent', audience: 'Empresas contratantes'/);
 assert.match(suite,/no es una bolsa de empleo/);
 assert.doesNotMatch(suite,/Vacantes y oportunidades según acceso/);
 assert.match(read('app\/(public)\/page.tsx'),/Módulos y soluciones conectadas/);
 assert.match(read('app\/(public)\/overview\/page.tsx'),/Soluciones conectadas, una plataforma/);
});
test('feature status still comes from configuration and account state',()=>{
 const roadmap=read('app/(public)/roadmap/page.tsx');
 const modules=read('app/modules/page.tsx');
 assert.match(roadmap,/pendingProductRoadmap/);
 assert.match(roadmap,/En preparación/);
 assert.match(modules,/status==='active'\?'Disponible':'Próximamente'/);
 assert.match(modules,/Tu suite Garciloga/);
});
test('owner tools remain behind existing guards and appear in suite navigation',()=>{
 const owner=read('app/inicio/orbit-platform-home.tsx');
 const nav=read('lib/navigation-workspaces.ts');
 assert.match(owner,/data\.isOwner && <Link prefetch=\{false\} className=\{hub\.actionCard\} href="\/admin\/direccion\/finanzas"/);
 assert.match(nav,/item\('Conoce Garciloga','\/overview','help'\)/);
 assert.match(nav,/item\('Cómo funciona','\/como-funciona','help'\)/);
});
test('outdated Android version claims removed from help and FAQ',()=>{
 assert.doesNotMatch(read('app/help/page.tsx'),/APK 1\.2\.0 aprobada/);
 assert.doesNotMatch(read('app/faq/page.tsx'),/APK Android 1\.2\.0 aprobada/);
 assert.match(read('app/faq/page.tsx'),/¿Garciloga Talent es una bolsa de empleo\?/);
});
