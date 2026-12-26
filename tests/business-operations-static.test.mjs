// Verificaciones estáticas de seguridad, encapsulamiento y UX del Frente 1.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
const root=new URL('..',import.meta.url).pathname;
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const walk=d=>fs.readdirSync(path.join(root,d),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const sql=read('supabase/migrations/20261104100001_business_ops_foundation.sql');

test('toda tabla business_ops_ tiene RLS y se revoca a anon',()=>{
 const tables=[...sql.matchAll(/create table public\.(business_ops_[a-z_]+)/g)].map(m=>m[1]);
 assert.ok(tables.length>=18);
 for(const t of tables){assert.match(sql,new RegExp(`alter table public\\.${t} enable row level security`),t);assert.match(sql.split('revoke all on public.')[1],new RegExp(t));}
 assert.ok(!/grant[^;]*to anon/.test(sql));
});
test('la migración no altera tablas compartidas',()=>{
 for(const shared of ['organizations','organization_memberships','profiles','notifications'])assert.ok(!new RegExp(`alter table public\\.${shared}\\b|drop table`).test(sql),shared);
 assert.ok(!/create (table|function|or replace function) public\.(?!business_ops_)/.test(sql));
});
test('funciones security definer fijan search_path',()=>{
 for(const m of sql.matchAll(/create or replace function[\s\S]*?\$\$/g))if(/security definer/.test(m[0]))assert.match(m[0],/set search_path=''/);
});
test('ausencias no guardan motivos médicos ni campos sensibles',()=>{
 const block=sql.match(/create table public\.business_ops_absences[\s\S]*?\);/)[0];
 assert.ok(!/(medical|health|diagnos|reason|salud|emoc)/i.test(block));
});
const files=walk('app/business/operations').concat(walk('app/api/business/operations'),walk('lib/business-operations'));
test('páginas y rutas resuelven el contexto en servidor',()=>{
 for(const f of files.filter(f=>/page\.tsx$|route\.ts$/.test(f))){const s=read(f);assert.ok(/requireOps\(|opsContext\(/.test(s),f);}
 const actions=read('app/business/operations/[organizationId]/actions.ts');
 assert.ok(actions.startsWith("'use server'"));assert.match(actions,/await opsContext\(org\)/);
 assert.ok(!/createAdminSupabase/.test(actions),'las acciones escriben con la sesión del usuario (RLS)');
});
test('no hay dependencias del Frente 2, Nara ni Detroid',()=>{
 for(const f of files){const s=read(f);assert.ok(!/business-intelligence|lib\/nara|detroid/i.test(s.replace(/Nara[^'"\n]*/g,'')),f);}
});
test('mutaciones de archivos exigen origen confiable y URLs firmadas cortas',()=>{
 const r=read('app/api/business/operations/[organizationId]/files/route.ts');
 assert.match(r,/trustedWorkspaceMutation/);assert.match(read('lib/business-operations/server.ts'),/createSignedUrl\(path,60/);
 assert.match(read('supabase/migrations/20261104100100_business_ops_storage.sql'),/false/);
});
test('UX: modo oscuro, responsive, movimiento reducido y foco visible',()=>{
 const css=read('app/business/operations/[organizationId]/ops.module.css');
 for(const re of [/data-appearance="dark"/,/@media \(max-width:600px\)/,/prefers-reduced-motion/,/focus-visible/,/backdrop-filter/])assert.match(css,re);
 const ui=read('app/business/operations/[organizationId]/ui.tsx');assert.match(ui,/aria-current/);assert.match(ui,/role="alert"/);
});
test('Team Pulse declara que no mide estados emocionales ni salud',()=>{
 assert.match(read('lib/business-operations/i18n.ts'),/No miden bienestar, emociones ni salud/);
 assert.match(read('app/business/operations/[organizationId]/pulse/page.tsx'),/pulse\.disclaimer/);
});
