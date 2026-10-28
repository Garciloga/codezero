import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const script=readFileSync(new URL('../scripts/detroid-dba-disposable-postgres.sh',import.meta.url),'utf8');

test('Detroid DBA PostgreSQL runner isolates disposable container and refuses network exposure',()=>{
 assert.match(script,/--network none/);
 assert.match(script,/-v "\$repo_root\/supabase\/migrations:\$repo_root\/supabase\/migrations:ro"/);
 assert.ok(!script.includes('-v "$repo_root:$repo_root:ro"'), 'must not expose the entire repository');
 assert.match(script,/postgres:17-alpine/);
 assert.match(script,/docker image inspect/);
 assert.match(script,/docker rm -f "\$container"/);
 assert.doesNotMatch(script,/docker pull/);
 assert.doesNotMatch(script,/--publish|--net(?:work)?=host/);
});

test('Detroid DBA runner uses a local-only PostgreSQL database, never production',()=>{
 assert.match(script,/DETROID_PG_TEST_DISPOSABLE=YES/);
 assert.match(script,/postgresql:\/\/postgres@127\.0\.0\.1:54322\/detroid_test_cas/);
 assert.match(script,/node scripts\/detroid-dba-gate\.mjs/);
 assert.match(script,/node_modules\/@electric-sql\/pglite/);
});
