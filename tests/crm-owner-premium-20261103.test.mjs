import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const page=source('app/admin/crm/page.tsx');
const css=source('app/admin/crm/crm-owner-premium.css');
const base=source('app/admin/crm/crm-premium.css');
const nav=source('lib/navigation-workspaces.ts');
const provider=source('app/components/appearance-provider.tsx');

test('Harkat owner dashboard keeps authorization and real data',()=>{
 for(const section of ['await operationsStaff()','await supportSession()','createAdminSupabase()',
  'overview?.pipeline??crmPipeline(activeRows,now)','serviceHealth(contracts??[],subs??[])','formatMxn(pipeline.weightedCents)']){
   assert.ok(page.includes(section),'Missing '+section);
 }
 assert.ok(page.includes('activeRows=rows.filter(x=>!archivedIds.has(x.id))'),'Archived prospects must not inflate the active pipeline');
 assert.doesNotMatch(page,/mockMetrics|fakeRevenue|syntheticSparkline/);
});

test('Harkat branding appears in navigation, page and commercial operations',()=>{
 assert.ok(page.includes('<h1>Harkat</h1>'));
 assert.ok(page.includes("title:'Harkat · Gestión comercial'"));
 assert.ok(page.includes('aria-label="Vistas de Harkat"'));
 assert.ok(nav.includes("item('Harkat','/admin/crm','company')"));
 assert.ok(!nav.includes("item('CRM','/admin/crm','company')"));
 for(const path of ['app/admin/page.tsx','app/admin/direccion/page.tsx',
  'app/admin/crm/solicitudes/page.tsx','app/admin/crm/talent/page.tsx',
  'app/admin/crm/talent/operaciones/page.tsx']){
  assert.match(source(path),/Harkat/,'Harkat not visible in '+path);
 }
 for(const keep of ['/admin/crm/talent','/admin/crm/talent/operaciones','CRM_VIEWS.map','CRM_SEGMENTS.map']){
  assert.ok(page.includes(keep),'Existing function or route changed: '+keep);
 }
});

test('Harkat appearance follows saved light, dark, schedule and custom palettes',()=>{
 for(const token of ['--vivo-bg','--vivo-surface','--vivo-text','--vivo-muted','--vivo-border','--vivo-soft','--vivo-primary','--user-accent-foreground']){
  assert.ok(css.includes('var('+token),'Missing appearance token '+token);
 }
 assert.ok(provider.includes('root.dataset.appearance = dark ? "dark" : "light"'));
 assert.ok(provider.includes('root.style.setProperty(token, color || fallback)'));
 assert.doesNotMatch(css,/color-scheme:\s*light/);
 assert.doesNotMatch(css,/prefers-color-scheme:\s*dark/);
 assert.doesNotMatch(css,/body:has\(\.crm-owner-ui\) \.vivo-sidebar/);
 assert.doesNotMatch(base,/prefers-color-scheme:\s*dark/);
 assert.match(css,/-webkit-text-fill-color:var\(--crm-ink\)!important/);
 assert.match(css,/-webkit-text-fill-color:var\(--crm-on-accent\)!important/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
});
