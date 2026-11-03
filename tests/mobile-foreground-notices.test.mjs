import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../app/mobile/mobile-notices.tsx",import.meta.url),"utf8");
test("Foreground updates are user-opt-in and cannot poll while app is hidden",()=>{
 assert.match(source,/watchWhileOpen/);
 assert.match(source,/document\.addEventListener\("visibilitychange",resume\)/);
 assert.match(source,/document\.removeEventListener\("visibilitychange",resume\)/);
 assert.match(source,/!document\.hidden && Date\.now\(\)-lastRefresh\.current>=120_000/);
 assert.doesNotMatch(source,/setInterval\(/);
 assert.match(source,/newCount>0 && watchWhileOpen/);
 assert.match(source,/Las notificaciones push necesitan/);
});
test("Notice retrieval remains private and abortable",()=>{
 assert.match(source,/credentials:"same-origin"/);
 assert.match(source,/cache:"no-store"/);
 assert.match(source,/controller\.current\?\.abort\(\)/);
 assert.match(source,/safeMobileNotice/);
 assert.match(source,/setIncomplete\(json\.incomplete===true\)/);
});
