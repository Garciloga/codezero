import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("Offline fallback exposes public microlearning but no account details or academic credit",()=>{
 const page=read("app/offline/page.tsx");
 assert.match(page,/Practica 3 minutos mientras vuelve la red/);
 for(const t of ["Atención al cliente","Onboarding","Gestión de proyectos"])assert.match(page,new RegExp(t));
 assert.match(page,/no cuentan como evaluaciones ni progreso académico/);
 assert.match(page,/no guarda copias de tus páginas privadas/);
 assert.doesNotMatch(page,/getServerUser|createServerSupabase|service_role|cookie|session_id/);
});
test("Existing PWA cache never stores authenticated HTML or API data",()=>{
 const sw=read("public/sw.js");
 assert.match(sw,/credentials: 'omit'/);
 assert.match(sw,/url\.pathname\.startsWith\('\/api\/'\)/);
 assert.match(sw,/request\.mode === 'navigate'/);
 assert.match(sw,/fetch\(request\)\.catch/);
 assert.doesNotMatch(sw,/cache\.put\(request\s*,/);
});
