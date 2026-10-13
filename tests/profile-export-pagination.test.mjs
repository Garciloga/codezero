import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

function loadTs(file, requireStub = () => { throw new Error("Unexpected import"); }) {
  const content = fs.readFileSync(file, "utf8");
  const output = ts.transpileModule(content, {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  }).outputText;
  const module = {exports: {}};
  new Function("require", "module", "exports", output)(requireStub, module, module.exports);
  return module.exports;
}
const {readWorkspacePages} = loadTs("lib/workspace-pages.ts");

function mockRoute({brokenPage = null} = {}) {
  const calls = new Map();
  const rows = {
    profiles: [{id:"user-a",email:"a@example.test",status:"active"}],
    exercise_attempts: Array.from({length:1201}, (_,i)=>({id:i+1,user_id:"user-a",exercise_id:"ex",answer:String(i)})),
    exam_attempts: Array.from({length:1201}, (_,i)=>({id:i+1,user_id:"user-a",exam_id:"exam",score:i})),
    lesson_progress: Array.from({length:1001}, (_,i)=>({id:i+1,user_id:"user-a",lesson_id:i+1})),
    project_submissions: Array.from({length:501}, (_,i)=>({id:i+1,user_id:"user-a",project_id:i+1})),
    certificates: Array.from({length:501}, (_,i)=>({id:i+1,user_id:"user-a"})),
  };
  rows.exercise_attempts.push({id:2000,user_id:"user-b",exercise_id:"private",answer:"NEVER_EXPORT"});
  function query(name) {
    const table = rows[name] ?? [];
    const filters = [];
    const ordering = [];
    let slice = null;
    const fetchRows = () => {
      const values = table.filter(row=>filters.every(([key,value])=>row[key]===value))
        .sort((a,b)=>{
          for(const key of ordering) {
            if(a[key]<b[key]) return -1;
            if(a[key]>b[key]) return 1;
          }
          return 0;
        });
      if(slice) {
        calls.set(name,(calls.get(name)??0)+1);
        if(name===brokenPage && slice[0]===500) return {data:null,error:new Error("Synthetic second page failure")};
      }
      return {data: slice ? values.slice(slice[0],slice[1]+1) : values.slice(0,1000), error:null};
    };
    const builder = {
      select(){return builder;},
      eq(key,value){filters.push([key,value]);return builder;},
      gte(){return builder;},
      order(key){ordering.push(key);return builder;},
      range(a,b){slice=[a,b];return builder;},
      maybeSingle(){return Promise.resolve({data:fetchRows().data[0]??null,error:null});},
      single(){return Promise.resolve({data:fetchRows().data[0]??null,error:null});},
      then(resolve,reject){return Promise.resolve(fetchRows()).then(resolve,reject);},
    };
    return builder;
  }
  const db = {auth:{getUser:async()=>({data:{user:{id:"user-a",email:"a@example.test",user_metadata:{}}}})},from:query};
  const requireStub = name => {
    const stubs = {
      "../../../../lib/admin": {createAdminSupabase:()=>db},
      "next/server": {NextResponse:{json:(body,opts={})=>Response.json(body,{status:opts.status??200,headers:opts.headers})}},
      "../../../../lib/supabase-server": {createServerSupabase:async()=>db},
      "../../../../lib/workspace-sandbox": {workspaceEnabled:()=>false},
      "../../../../lib/rate-limit": {consumeRateLimit:async()=>({allowed:true})},
      "../../../../lib/role-training-policy": {roleTrainingEnabled:()=>false},
      "../../../../lib/workspace-pages": {readWorkspacePages},
    };
    if(!Object.hasOwn(stubs,name)) throw Error("Unexpected module: "+name);
    return stubs[name];
  };
  const route = loadTs("app/api/profile/export/route.ts",requireStub);
  return {GET:route.GET,calls};
}

test("profile export collects every page of exercise/exam and other high-volume records", async () => {
  const {GET,calls} = mockRoute();
  const response = await GET();
  assert.equal(response.status,200);
  assert.match(response.headers.get("Cache-Control"),/no-store/);
  const body = await response.json();
  assert.equal(body.learning.exercise_attempts.length,1201);
  assert.equal(body.learning.exam_attempts.length,1201);
  assert.equal(body.learning.lesson_progress.length,1001);
  assert.equal(body.learning.project_submissions.length,501);
  assert.equal(body.learning.certificates.length,501);
  assert.equal(body.learning.exercise_attempts.at(-1).answer,"1200");
  assert.equal(body.learning.exercise_attempts.some(x=>x.answer==="NEVER_EXPORT"),false);
  for(const name of ["exercise_attempts","exam_attempts","lesson_progress"])
    assert.equal(calls.get(name),3,name+" must fetch a third page");
});

test("profile export fails closed when a later page cannot be retrieved", async () => {
  const {GET} = mockRoute({brokenPage:"exam_attempts"});
  const response = await GET();
  assert.equal(response.status,500);
  assert.deepEqual(await response.json(),{error:"EXPORT_FAILED"});
});

test("pagination helper detects non-terminating results instead of silently truncating", async () => {
  const result = await readWorkspacePages(async()=>({data:Array.from({length:500},()=>1),error:null}));
  assert.equal(result.data,null);
  assert.equal(result.error.message,"ROSTER_TOO_LARGE");
});
