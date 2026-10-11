import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {publicDiagnosticEnabled,diagnosticStages,diagnosticResult} from "../lib/public-diagnostic.ts";
import published from "../lib/position-curricula/published.json" with {type:"json"};

const levels=Array.from({length:15},(_,i)=>({number:i+1,title:"L"+(i+1)}));
test("public diagnostic stays off unless explicitly enabled",()=>{
 assert.equal(publicDiagnosticEnabled({}),false);
 assert.equal(publicDiagnosticEnabled({CODEZERO_PUBLIC_DIAGNOSTIC:"true"}),false);
 assert.equal(publicDiagnosticEnabled({CODEZERO_PUBLIC_DIAGNOSTIC:"1"}),true);
 const page=fs.readFileSync("app/(public)/diagnostico/page.tsx","utf8");
 assert.match(page,/if\(!publicDiagnosticEnabled\(\)\)notFound\(\)/);
 assert.match(fs.readFileSync("app/sitemap.ts","utf8"),/if \(publicDiagnosticEnabled\(\)\) paths\.splice/);
});
test("stages group the published levels in order, three at a time",()=>{
 const stages=diagnosticStages([...levels].reverse());
 assert.equal(stages.length,5);
 assert.deepEqual(stages.map(s=>[s.from,s.to]),[[1,3],[4,6],[7,9],[10,12],[13,15]]);
 assert.deepEqual(diagnosticStages(levels.slice(0,8)).map(s=>[s.from,s.to]),[[1,3],[4,6],[7,8]]);
});
test("focus is the first stage the person cannot yet do alone",()=>{
 const stages=diagnosticStages(levels);
 assert.equal(diagnosticResult(stages,[0,0,0,0,0]).focusLevel,1);
 assert.equal(diagnosticResult(stages,[3,2,1,0,3]).focusLevel,7);
 assert.deepEqual(diagnosticResult(stages,[3,2,1,0,3]).stages.map(s=>s.status),["strong","strong","reinforce","new","strong"]);
 assert.equal(diagnosticResult(stages,[2,2,3,2,2]).focusLevel,null);
 assert.throws(()=>diagnosticResult(stages,[1,2]),/INVALID_RATINGS/);
 assert.throws(()=>diagnosticResult(stages,[1,2,3,4,0]),/INVALID_RATINGS/);
});
test("the public page never ships exam material, storage or network calls",()=>{
 const client=fs.readFileSync("app/components/public-diagnostic.tsx","utf8"),page=fs.readFileSync("app/(public)/diagnostico/page.tsx","utf8");
 for(const src of [client,page]){assert.doesNotMatch(src,/decisions|\.exams|correct|fetch\(|localStorage|sessionStorage|supabase\.from/);}
 assert.match(page,/l\.title\[locale\]/);
});
test("sitemap lists the catalog and every published program",()=>{
 const src=fs.readFileSync("app/sitemap.ts","utf8"),robots=fs.readFileSync("app/robots.ts","utf8");
 assert.match(src,/"\/programas", "\/companies"/);
 assert.match(src,/published\.map\(\(program\) => `\/programas\/\$\{program\.key\}`\)/);
 assert.match(robots,/allow: \["\/", "\/programas", "\/companies"/);
 assert.equal(published.length,9);
});
