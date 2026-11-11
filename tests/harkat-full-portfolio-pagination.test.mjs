import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../app/admin/crm/page.tsx',import.meta.url),'utf8');

test('Harkat CRM reads all accounts and archived records in stable pages, never only 500',()=>{
 assert.doesNotMatch(page,/from\('crm_accounts'\)[^\n]*\.limit\(500\)/);
 assert.match(page,/loadCrmAccounts\(admin\)/);
 assert.match(page,/loadCrmArchives\(admin\)/);
 assert.match(page,/CRM_BATCH_SIZE=250,CRM_READ_LIMIT=20000,CRM_PAGE_SIZE=50/);
 assert.match(page,/\.order\('updated_at',\{ascending:false\}\)\.order\('id',\{ascending:false\}\)\.range\(offset,offset\+CRM_BATCH_SIZE-1\)/);
 assert.match(page,/if\(batch\.length<CRM_BATCH_SIZE\)return rows/);
 assert.match(page,/throw Error\('CRM_ACCOUNTS_READ_LIMIT'\)/);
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
