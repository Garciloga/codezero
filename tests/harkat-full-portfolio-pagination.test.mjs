import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../app/admin/crm/page.tsx',import.meta.url),'utf8');

test('Harkat uses bounded projections instead of sequential full portfolio reads',()=>{
 assert.doesNotMatch(page,/loadCrmAccounts|loadCrmArchives|CRM_READ_LIMIT|CRM_BATCH_SIZE/);
 assert.match(page,/loadCrmAccountPage\(admin,sp\)/);
 assert.match(page,/loadCrmOverview\(admin,view,sp.tareas,now\)/);
 assert.match(page,/loadCrmCompanyDeals\(admin,view==='empresas'\?orgs.map\(o=>o.id\):\[\]\)/);
 assert.match(page,/deal=companyDeals.get\(o.id\)/);
});

test('Harkat pagination uses entire filtered portfolio but displays just one page',()=>{
 assert.match(page,/const filtered=filterCrmRows/);
 assert.match(page,/Math\.ceil\(filteredCount\/CRM_PAGE_SIZE\)/);
 assert.match(page,/accountPage\?\.rows\?\?filtered\.slice\(\(pageNumber-1\)\*CRM_PAGE_SIZE,pageNumber\*CRM_PAGE_SIZE\)/);
 assert.match(page,/<tbody>\{displayed\.map\(r=>/);
 assert.match(page,/aria-label="Páginas de prospectos y clientes"/);
 assert.match(page,/pageHref\(pageNumber\+1\)/);
 assert.match(page,/pageHref\(pageNumber-1\)/);
 assert.match(page,/\<\/nav\>\}/);
 assert.match(page,/pagina:sp\.pagina/);
 assert.match(page,/overview\?\.pipeline\?\?crmPipeline\(activeRows,now\)/);
 assert.match(page,/pipelineCards\.filter\(a=>a\.stage===s\)/);
 assert.match(page,/await operationsStaff\(\)/);
 assert.match(page,/await supportSession\(\)/);
});
