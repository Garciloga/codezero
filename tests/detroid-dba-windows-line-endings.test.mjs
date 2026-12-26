import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const fixture=await readFile(new URL('./fixtures/detroid_attempt_store_qa_before_upgrade.sql',import.meta.url),'utf8');
const lf=text=>text.replace(/\r\n?/g,'\n');
const md5=text=>createHash('md5').update(text,'utf8').digest('hex');
function attemptBody(sql){
 const declaration=sql.indexOf('create function public.detroid_attempt_store(');
 assert.ok(declaration>=0,'expected legacy QA function declaration');
 const marker=sql.indexOf('as $$',declaration);
 assert.ok(marker>=0,'expected PL/pgSQL dollar quote');
 const start=marker+'as $$'.length;
 const end=sql.indexOf('$$;',start);
 assert.ok(end>start,'expected function end');
 return sql.slice(start,end);
}

test('historical QA function fingerprint is identical on LF and CRLF checkouts',()=>{
 const canonical=attemptBody(lf(fixture));
 assert.equal(canonical.length,3459);
 assert.equal(md5(canonical),'4f2611ad6bd3459f304ed001f7e0c3e3');
 const windows=canonical.replace(/\n/g,'\r\n');
 assert.equal(md5(windows),'c94e3f62e9f0b814f700ab64d826817d');
 assert.equal(md5(lf(windows)),md5(canonical));
});

test('existing-QA upgrade tests normalize SQL fixtures before passing them to PGlite',async()=>{
 const file=await readFile(new URL('./detroid-dba-existing-qa-upgrade.test.mjs',import.meta.url),'utf8');
 assert.match(file,/async function loadSqlFixture\(url\)/);
 assert.match(file,/\.replace\(\/\\r\\n\?\/g,'\\n'\)/);
 for(const name of ['baseline','migration','rollback']){
  assert.match(file,new RegExp('const '+name+'=await loadSqlFixture\\('));
 }
});
