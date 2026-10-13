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

function mockRoute({brokenPage = null, workspaceActive = false, authorized = true, rateAllowed = true} = {}) {
  const calls = new Map();
  const queriedTables = [];
  const rows = {
    profiles: [{id:"user-a",email:"a@example.test",status:"active"}],
    activation_events: Array.from({length:1201}, (_,i)=>({
      user_id:"user-a",
      event:"activation-"+String(i).padStart(5,"0"),
      observed_at:new Date(Date.UTC(2020,0,1)+i*86400000).toISOString(),
    })),
    progress: Array.from({length:1201}, (_,i)=>({user_id:"user-a",level:i+1,completed:i%2===0})),
    usage_monthly: Array.from({length:1201}, (_,i)=>({user_id:"user-a",period_start:String(i).padStart(4,"0"),exercises:i})),
    exercise_attempts: Array.from({length:1201}, (_,i)=>({id:i+1,user_id:"user-a",exercise_id:"ex",answer:String(i)})),
    exam_attempts: Array.from({length:1201}, (_,i)=>({id:i+1,user_id:"user-a",exam_id:"exam",score:i})),
    lesson_progress: Array.from({length:1001}, (_,i)=>({id:i+1,user_id:"user-a",lesson_id:i+1})),
    project_submissions: Array.from({length:501}, (_,i)=>({id:i+1,user_id:"user-a",project_id:i+1})),
    certificates: Array.from({length:501}, (_,i)=>({id:i+1,user_id:"user-a"})),
    cs_course_units: Array.from({length:1201}, (_,i)=>({unit_index:i+1,user_id:"user-a",choice:"selected-"+i})),
    cs_course_attempts: Array.from({length:1201}, (_,i)=>({id:i+1,user_id:"user-a",score:i})),
    cs_course_projects: Array.from({length:1001}, (_,i)=>({id:i+1,user_id:"user-a",status:"draft"})),
    addon_billing_operations: Array.from({length:501}, (_,i)=>({id:i+1,user_id:"user-a",action:"synthetic"})),
    issued_block_diplomas: Array.from({length:1201}, (_,i)=>({id:String(i+1).padStart(5,"0"),user_id:"user-a",level_number:i+1})),
    organization_memberships: Array.from({length:501}, (_,i)=>({organization_id:"org-"+String(i).padStart(5,"0"),user_id:"user-a",role:"student"})),
    certificate_publications: Array.from({length:1201}, (_,i)=>({certificate_id:String(i+1).padStart(5,"0"),user_id:"user-a",public_id:"p"+i})),
  };
  rows.activation_events.push({user_id:"user-b",event:"NEVER_EXPORT",observed_at:"2024-01-01T00:00:00.000Z"});
  rows.exercise_attempts.push({id:2000,user_id:"user-b",exercise_id:"private",answer:"NEVER_EXPORT"});
  rows.progress.push({user_id:"user-b",level:9999,completed:true});
  rows.usage_monthly.push({user_id:"user-b",period_start:"9999",exercises:99999});
  rows.cs_course_units.push({unit_index:9999,user_id:"user-b",choice:"NEVER_EXPORT"});
  rows.cs_course_attempts.push({id:2000,user_id:"user-b",score:99999});
  rows.issued_block_diplomas.push({id:"99999",user_id:"user-b",level_number:9999});
  rows.certificate_publications.push({certificate_id:"99999",user_id:"user-b",public_id:"NEVER_EXPORT"});
  rows.organization_memberships.push({organization_id:"org-99999",user_id:"user-b",role:"owner"});
  function query(name) {
    queriedTables.push(name);
    const table = rows[name] ?? [];
    const filters = [];
    const lowerBounds = [];
    const ordering = [];
    let slice = null;
    const fetchRows = () => {
      const values = table.filter(row=>filters.every(([key,value])=>row[key]===value) && lowerBounds.every(([key,value])=>String(row[key])>=String(value)))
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
      gte(key,value){lowerBounds.push([key,value]);return builder;},
      order(key){ordering.push(key);return builder;},
      range(a,b){slice=[a,b];return builder;},
      maybeSingle(){return Promise.resolve({data:fetchRows().data[0]??null,error:null});},
      single(){return Promise.resolve({data:fetchRows().data[0]??null,error:null});},
      then(resolve,reject){return Promise.resolve(fetchRows()).then(resolve,reject);},
    };
    return builder;
  }
  const db = {auth:{getUser:async()=>({data:{user:authorized ? {id:"user-a",email:"a@example.test",user_metadata:{}} : null}})},from:query};
  const requireStub = name => {
    const stubs = {
      "../../../../lib/admin": {createAdminSupabase:()=>db},
      "next/server": {NextResponse:{json:(body,opts={})=>Response.json(body,{status:opts.status??200,headers:opts.headers})}},
      "../../../../lib/supabase-server": {createServerSupabase:async()=>db},
      "../../../../lib/workspace-sandbox": {workspaceEnabled:()=>workspaceActive},
      "../../../../lib/rate-limit": {consumeRateLimit:async()=>({allowed:rateAllowed,retry_after_seconds:61})},
      "../../../../lib/role-training-policy": {roleTrainingEnabled:()=>false},
      "../../../../lib/workspace-pages": {readWorkspacePages},
    };
    if(!Object.hasOwn(stubs,name)) throw Error("Unexpected module: "+name);
    return stubs[name];
  };
  const route = loadTs("app/api/profile/export/route.ts",requireStub);
  return {GET:route.GET,calls,queriedTables};
}


test("profile export refuses unauthenticated requests before reading any table", async () => {
  const {GET,calls,queriedTables} = mockRoute({authorized:false,workspaceActive:true});
  const response = await GET();
  assert.equal(response.status,401);
  assert.deepEqual(await response.json(),{error:"UNAUTHENTICATED"});
  assert.equal(queriedTables.length,0);
  assert.equal(calls.size,0);
});

test("profile export rate limiting returns 429 without querying personal data", async () => {
  const {GET,calls,queriedTables} = mockRoute({rateAllowed:false,workspaceActive:true});
  const response = await GET();
  assert.equal(response.status,429);
  assert.equal(response.headers.get("Retry-After"),"61");
  assert.deepEqual(await response.json(),{error:"RATE_LIMITED"});
  assert.equal(queriedTables.length,0);
  assert.equal(calls.size,0);
});

test("profile export collects every page of exercise/exam and other high-volume records", async () => {
  const {GET,calls} = mockRoute();
  const response = await GET();
  assert.equal(response.status,200);
  assert.match(response.headers.get("Cache-Control"),/no-store/);
  const body = await response.json();
  assert.equal(body.learning.progress.length,1201);
  assert.equal(body.usage.length,1201);
  assert.equal(body.learning.progress.some(x=>x.level===9999),false);
  assert.equal(body.usage.some(x=>x.exercises===99999),false);
  assert.equal(body.learning.exercise_attempts.length,1201);
  assert.equal(body.learning.exam_attempts.length,1201);
  assert.equal(body.learning.lesson_progress.length,1001);
  assert.equal(body.learning.project_submissions.length,501);
  assert.equal(body.learning.certificates.length,501);
  assert.equal(body.learning.exercise_attempts.at(-1).answer,"1200");
  assert.equal(body.learning.exercise_attempts.some(x=>x.answer==="NEVER_EXPORT"),false);
  for(const name of ["progress","usage_monthly"])
    assert.equal(calls.get(name),3,name+" must fetch every historical page");
  for(const name of ["exercise_attempts","exam_attempts","lesson_progress"])
    assert.equal(calls.get(name),3,name+" must fetch a third page");
});

test("profile export paginates full retained activation history and isolates the authenticated user", async () => {
  const {GET,calls} = mockRoute();
  const response = await GET();
  assert.equal(response.status,200);
  const body = await response.json();
  assert.equal(body.activation_events.length,1201);
  assert.equal(body.activation_events[0].event,"activation-00000");
  assert.equal(body.activation_events.at(-1).event,"activation-01200");
  assert.equal(body.activation_events[0].observed_at.startsWith("2020-"),true,"retained records older than 90 days must be exported");
  assert.equal(body.activation_events.some(row=>row.event==="NEVER_EXPORT"),false,"other users must never be exported");
  assert.equal(calls.get("activation_events"),3,"the final page of retained events must be included");
});

test("profile export fails closed when activation history pagination fails", async () => {
  const {GET} = mockRoute({brokenPage:"activation_events"});
  const response = await GET();
  assert.equal(response.status,500);
  assert.deepEqual(await response.json(),{error:"EXPORT_FAILED"});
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

test("profile export pages high-volume Customer Success and addon records in active workspace", async () => {
  const {GET,calls} = mockRoute({workspaceActive:true});
  const response = await GET();
  assert.equal(response.status,200);
  const body = await response.json();
  assert.equal(body.workspace.customer_success.units.length,1201);
  assert.equal(body.workspace.customer_success.units.at(-1).unit_index,1201);
  assert.equal(body.workspace.customer_success.units.some(x=>x.choice==="NEVER_EXPORT"),false);
  assert.equal(body.workspace.customer_success.attempts.length,1201);
  assert.equal(body.workspace.customer_success.projects.length,1001);
  assert.equal(body.workspace.billing_operations.length,501);
  assert.equal(body.workspace.diplomas.length,1201);
  assert.equal(body.workspace.certificate_publications.length,1201);
  assert.equal(body.workspace.memberships.length,501);
  assert.equal(body.workspace.diplomas.some(x=>x.level_number===9999),false);
  assert.equal(body.workspace.certificate_publications.some(x=>x.public_id==="NEVER_EXPORT"),false);
  assert.equal(body.workspace.memberships.some(x=>x.organization_id==="org-99999"),false);
  for(const name of ["issued_block_diplomas","certificate_publications"])
    assert.equal(calls.get(name),3,name+" must page records instead of truncating");
  assert.equal(calls.get("organization_memberships"),2);
  assert.equal(body.workspace.customer_success.attempts.some(x=>x.score===99999),false);
  for(const name of ["cs_course_units","cs_course_attempts","cs_course_projects"])
    assert.equal(calls.get(name),3,name+" must read all 3 pages");
  assert.equal(calls.get("addon_billing_operations"),2);
});

test("workspace certificate publication export fails closed after a later page fails", async () => {
  const {GET} = mockRoute({workspaceActive:true,brokenPage:"certificate_publications"});
  const response = await GET();
  assert.equal(response.status,500);
  assert.deepEqual(await response.json(),{error:"EXPORT_FAILED"});
});

test("workspace export fails closed when a later course-unit history page is missing", async () => {
  const {GET} = mockRoute({workspaceActive:true,brokenPage:"cs_course_units"});
  const response = await GET();
  assert.equal(response.status,500);
  assert.deepEqual(await response.json(),{error:"EXPORT_FAILED"});
});

test("workspace export also fails closed after a later page fails", async () => {
  const {GET} = mockRoute({workspaceActive:true,brokenPage:"cs_course_attempts"});
  const response = await GET();
  assert.equal(response.status,500);
  assert.deepEqual(await response.json(),{error:"EXPORT_FAILED"});
});
