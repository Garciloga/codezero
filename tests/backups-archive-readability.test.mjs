import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const verify=readFileSync('scripts/backups/verify.mjs','utf8');
const offsite=readFileSync('scripts/backups/offsite.mjs','utf8');

test('a verification result requires complete private object inventory',()=>{
 assert.match(verify,/complete\.encryptedObjects!==complete\.objectCount\+3/);
 assert.match(verify,/blobs\.length!==complete\.objectCount\+4/);
 assert.match(offsite,/await upload\('database\.dump\.enc'/);
 assert.match(offsite,/await upload\('source\.bundle\.enc'/);
 assert.match(offsite,/await upload\('manifest\.enc'/);
 assert.match(offsite,/complete\.json/);
});
test('decrypted backup must contain a readable PostgreSQL 17 custom archive and valid Git bundle',()=>{
 assert.match(verify,/execFileSync\('docker'/);
 assert.match(verify,/postgres:17-alpine','pg_restore','--list'/);
 assert.match(verify,/DATABASE_ARCHIVE_CATALOG_UNREADABLE/);
 assert.match(verify,/execFileSync\('git',\['bundle','verify',plainSource\]/);
 assert.match(verify,/SOURCE_GIT_BUNDLE_UNREADABLE/);
});
test('archive verification never falsely claims the database was restored',()=>{
 assert.match(verify,/verificationScope:'archive-integrity'/);
 assert.match(verify,/restorationTested:false/);
 assert.match(verify,/recoveryReady:false/);
 assert.match(verify,/status:strict\?'ARCHIVE_INTEGRITY_VERIFIED':'CORE_ARCHIVE_INTEGRITY_VERIFIED'/);
 assert.doesNotMatch(verify,/status:strict\?'FULLY_VERIFIED'/);
 assert.match(verify,/DATABASE_PLAIN_HASH_MISMATCH/);
 assert.match(verify,/STORAGE_PLAIN_HASH_MISMATCH/);
});
