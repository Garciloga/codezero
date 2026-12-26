import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const panel=readFileSync(new URL('../app/admin/page.tsx',import.meta.url),'utf8');
const archive=readFileSync(new URL('../app/admin/users/history/page.tsx',import.meta.url),'utf8');

test('main panel counts only non-deleted active users',()=>{
  assert.match(panel,/\.is\("deleted_at", null\)\.eq\("status", "active"\)/);
  assert.match(panel,/\.neq\("role", "owner"\)/);
  assert.doesNotMatch(panel,/Usuarios registrados \(histórico\)/);
  assert.doesNotMatch(panel,/Registros históricos: \{userCount/);
});

test('archived profiles are shown only on separate owner-only page',()=>{
  assert.match(panel,/href="\/admin\/users\/history"/);
  assert.match(archive,/await requireOwner\(user\.id\)/);
  assert.match(archive,/\.not\("deleted_at", "is", null\)/);
  assert.match(archive,/\.range\(\(page - 1\) \* PAGE_SIZE, page \* PAGE_SIZE - 1\)/);
  assert.match(archive,/<h3>Usuario eliminado<\/h3>/);
  assert.doesNotMatch(archive,/record\.email|record\.full_name|\.select\("[^"]*email/);
  assert.doesNotMatch(archive,/action="\/api\/admin\/users\/update"/);
});
