import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {allPayloads} from "./draft-course-import-payload.mjs";

// All data in this check lives in an ephemeral in-memory database.
const db=new PGlite();
await db.exec([
 "create role anon;","create role authenticated;","create role service_role bypassrls;",
 "grant usage on schema public to authenticated,service_role;"
].join("\n"));
await db.exec(readFileSync("supabase/sandbox/migrations/20261024120000_draft_course_content_import.sql","utf8"));
await db.exec(readFileSync("supabase/sandbox/migrations/20261024140000_draft_course_translations.sql","utf8"));
await db.exec("grant all on all tables in schema public to service_role;");
let checks=0;
const check=async(label,fn)=>{await fn();checks++;console.log("PASS",label);};
const as=async(role,fn)=>{await db.exec("set role "+role);try{return await fn();}finally{await db.exec("reset role");}};
const run=(sql,params)=>as("service_role",()=>db.query(sql,params));
const payloads=allPayloads();

await check("imports all 19 draft courses and 351 units",async()=>{
 for(const p of payloads)assert.equal((await run("select public.import_draft_course_version($1::jsonb) r",[JSON.stringify(p)])).rows[0].r,"imported");
 assert.equal((await run("select count(*)::int n from public.draft_course_versions")).rows[0].n,19);
 assert.equal((await run("select count(*)::int n from public.draft_course_units")).rows[0].n,351);
 assert.equal((await run("select count(*)::int n from public.draft_course_unit_keys")).rows[0].n,351);
});
await check("translations for the seven new courses are stored per unit without answer keys",async()=>{
 const r=(await run("select count(*) filter(where translations ?& array['en','pt','fr'])::int t, count(*) filter(where translations='{}'::jsonb)::int e, bool_and(not (translations::text like '%expectedValue%')) clean from public.draft_course_units")).rows[0];
 assert.equal(r.t,105);assert.equal(r.e,246);assert.equal(r.clean,true);
 const t=(await run("select translations->'en'->>'title' en,translations->'fr'->'practices'->0->>'id' fr_id from public.draft_course_units where unit_id='qbr_executive-p1-u1'")).rows[0];
 assert.equal(t.en,"QBR goal and audience");assert.equal(t.fr_id,"qbr_executive-p1-u1-e1");
});
await check("re-import of identical content is a no-op",async()=>{
 for(const p of payloads)assert.equal((await run("select public.import_draft_course_version($1::jsonb) r",[JSON.stringify(p)])).rows[0].r,"unchanged");
 assert.equal((await run("select count(*)::int n from public.draft_course_units")).rows[0].n,351);
});
await check("changed content under an existing version is refused",async()=>{
 const p={...payloads[0],content_hash:"0".repeat(64)};
 await assert.rejects(run("select public.import_draft_course_version($1::jsonb)",[JSON.stringify(p)]),/VERSION_CONTENT_CHANGED/);
});
await check("learners read nothing while unpublished and never read answer keys",async()=>{
 assert.equal((await as("authenticated",()=>db.query("select count(*)::int n from public.draft_course_units"))).rows[0].n,0);
 await assert.rejects(as("authenticated",()=>db.query("select * from public.draft_course_unit_keys")));
 await assert.rejects(as("authenticated",()=>db.query("select public.import_draft_course_version('{}'::jsonb)")));
});
await check("publication requires recorded owner approval",async()=>{
 await assert.rejects(run("update public.draft_course_versions set published=true where course_key='retention'"));
 await run("select public.approve_draft_course_version('retention',$1,'Aprobado por el propietario 2026-10-24')",[payloads.find(p=>p.course_key==="retention").version]);
 await run("update public.draft_course_versions set published=true where course_key='retention'");
 assert.equal((await as("authenticated",()=>db.query("select count(*)::int n from public.draft_course_units"))).rows[0].n,24);
 await assert.rejects(as("authenticated",()=>db.query("select * from public.draft_course_unit_keys")));
});
await check("rollback removes an unpublished version but keeps published ones",async()=>{
 const q=payloads.find(p=>p.course_key==="qbr_executive");
 await run("select public.rollback_draft_course_version('qbr_executive',$1)",[q.version]);
 assert.equal((await run("select count(*)::int n from public.draft_course_units where course_key='qbr_executive'")).rows[0].n,0);
 assert.equal((await run("select count(*)::int n from public.draft_course_unit_keys where course_key='qbr_executive'")).rows[0].n,0);
 await assert.rejects(run("select public.rollback_draft_course_version('retention',$1)",[payloads.find(p=>p.course_key==="retention").version]),/NOT_ROLLBACKABLE/);
 assert.equal((await run("select public.import_draft_course_version($1::jsonb) r",[JSON.stringify(q)])).rows[0].r,"imported");
});
console.log(checks+" checks passed");
