import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {INTERNAL_OPERATIONS} from '../lib/internal-operations.mjs';

const root = new URL('../',import.meta.url);
const read = path => readFileSync(fileURLToPath(new URL(path,root)),'utf8');

test('all four localizations support every operational module and status', () => {
  const keys = new Set([
    'availableModules','plannedModules','plannedNote','noModules','loadError','retry','saveRole','revokeWarning','confirmRevoke',
    'staffRange','paginationLabel','previousPage','nextPage','pageLabel','noActiveStaffOnPage','scopedStaffInfo','updatedMessage',
    ...INTERNAL_OPERATIONS.flatMap(item=>[item.titleKey,item.descriptionKey])
  ]);
  for(const locale of ['es','en','pt','fr']){
    const copy = JSON.parse(read('lib/localization/internal-'+locale+'.json'));
    for(const key of keys) assert.ok(typeof copy[key]==='string'&&copy[key].trim(),locale+': '+key);
  }
});

test('internal operations home stays server-authorized and never promotes planned modules', () => {
  const page=read('app/internal/page.tsx');
  assert.match(page,/await getInternalAccess\(user\.id\)/);
  assert.match(page,/if \(!access\.staff\) redirect\('\/dashboard'\)/);
  assert.match(page,/visibleInternalOperations\(access\.permissions, access\.owner, process\.env\.GARCILOGA_COURSE_EDITOR===\x271\x27\)/);
  assert.match(page,/item\.href\s*\?/);
  assert.match(page,/planned\.map\(renderCard\)/);
});

test('staff management refuses partial fetches before rendering mutation forms', () => {
  const page=read('app/internal/team/page.tsx');
  const errorGuard=page.indexOf('.some(result=>result.error||!result.data)');
  const mutationForm=page.indexOf('<form method="post"');
  assert.ok(errorGuard>0,'a load failure guard is required');
  assert.ok(mutationForm>errorGuard,'mutation forms must appear after the error guard');
  assert.match(page,/role="alert"/);
  assert.match(page,/<details className="ops-revoke-confirm">/);
  assert.match(page,/\{t\.revokeWarning\}/);
  assert.match(page,/\{t\.confirmRevoke\}/);
  assert.match(page,/s\.active\?t\.saveRole:t\.saveReactivate/);
});

test('staff page counts all staff, scopes sensitive lookups and paginates without silent truncation', () => {
  const page=read('app/internal/team/page.tsx');
  assert.match(page,/await requireOwner\(user\.id\)/);
  assert.match(page,/parseStaffPage\(params\.page\)/);
  assert.match(page,/select\('user_id',\{count:'exact',head:true\}\)/);
  assert.match(page,/select\('user_id,role_key,active'\)/);
  assert.match(page,/\.order\('user_id',\{ascending:true\}\)/);
  assert.match(page,/\.range\(pager\.offset,pager\.offset\+STAFF_PAGE_SIZE-1\)/);
  assert.match(page,/Number\.isSafeInteger\(countResult\.count\)/);
  assert.match(page,/staffPageWindow\(requestedPage,countResult\.count\)/);
  assert.match(page,/staff\.length!==Math\.max\(0,pager\.last-pager\.first\+1\)/);
  assert.match(page,/\.in\('id',staffIds\)/);
  assert.match(page,/\.in\('user_id',staffIds\)/);
  assert.match(page,/select\('id,full_name,email,role,deleted_at'\)/);
  assert.match(page,/completeStaffScope\(staff,users\)/);
  assert.match(page,/editableStaffOnPage\(staff,users\)/);
  assert.doesNotMatch(page,/users\.length!==staff\.length/);
  assert.match(page,/permissionTargets\.length>0/);
  assert.match(page,/pager\.hasPrevious/);
  assert.match(page,/pager\.hasNext/);
  assert.doesNotMatch(page,/\.limit\((?:200|500)\)/);
});
