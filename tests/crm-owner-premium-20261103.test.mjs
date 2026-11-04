import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../app/admin/crm/page.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/admin/crm/crm-owner-premium.css',import.meta.url),'utf8');

test('CRM owner dashboard preserves server-side guards and live data',()=>{
 assert.match(page,/await operationsStaff\(\)/);
 assert.match(page,/await supportSession\(\)/);
 assert.match(page,/createAdminSupabase\(\)/);
 assert.match(page,/crmPipeline\(rows\)/);
 assert.match(page,/formatMxn\(pipeline\.weightedCents\)/);
 assert.match(page,/pipeline\.byStage\.lost\.count/);
 assert.match(page,/serviceHealth\(contracts\?\?\[\],subs\?\?\[\]\)/);
 assert.doesNotMatch(page,/mockMetrics|fakeRevenue|syntheticSparkline/);
});

test('CRM routes and content match the approved visual proposal',()=>{
 for(const value of ['crm-owner-ui','crm-talent-banner','crm-talent-actions','crm-kpi-header',
  'Pronóstico ponderado','Ventas cerradas este mes','Tasa de cierre','Seguimientos vencidos',
  'Embudo activo','Servicios y renovaciones']){
  assert.ok(page.includes(value),'Missing '+value);
 }
 for(const link of ['/admin/crm/talent','/admin/crm/talent/operaciones']){
  assert.ok(page.includes(link),'Missing '+link);
 }
 assert.match(page,/CRM_VIEWS\.map/);
 assert.match(page,/CRM_SEGMENTS\.map/);
});

test('CRM palette remains light and accessible regardless of OS dark preference',()=>{
 assert.match(css,/:root \.crm-x\.crm-owner-ui/);
 assert.match(css,/--crm-glass:#ffffff/);
 assert.match(css,/background:#fff;color:#163a2c/);
 assert.match(css,/color:#fff;background:#067148/);
 assert.match(css,/body:has\(\.crm-owner-ui\) \.vivo-sidebar/);
 assert.doesNotMatch(css,/@media\s*\(prefers-color-scheme:\s*dark\)/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
});
