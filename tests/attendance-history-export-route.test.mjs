import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const result = await build({
  entryPoints: ["app/api/v1/timecards/history/export/route.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  plugins: [{
    name: "attendance-fixtures",
    setup(plugin) {
      plugin.onResolve({filter:/^(pdfkit|fontkit|sharp)$/},args=>({path:pathToFileURL(require.resolve(args.path)).href,external:true}));
      plugin.onResolve({ filter: /time-tracking\/(server|attendance-history-server|page-context)$/ }, args =>
        ({ path: args.path.split("/").at(-1), namespace: "fixture" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: {
          server: `
            export const isUuid=value=>/^[0-9a-f-]{36}$/i.test(value);
            export const json=(body,status)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
            export const readJson=async req=>req.json().catch(()=>null);
            export const sha256=String;
            export const ttActor=async(req,org,opts)=>org==="qa"
              && (opts.need!=="admin" || new URL(req.url).searchParams.get("fixtureRole")==="admin")
              ? {org,userId:"fixture-admin",isAdmin:new URL(req.url).searchParams.get("fixtureRole")==="admin",admin:{rpc(name,args,options){
                  if(name==="ops_enqueue"){globalThis.attendanceEnqueue=args;return {data:"10000000-0000-4000-8000-000000000001"};}
                  if(name==="tt_report_departments_at"){globalThis.attendanceDepartmentsAt=args;return {data:(args.p_cards??[]).map(id=>({card_id:id,department_name:"Departamento histórico"}))};}
                  return {select:columns=>{
                    if(name==="tt_report_assignment_scope"){
                      globalThis.attendanceScopeArgs=args;
                      return this.from("tt_calculated_timecards").select(columns,options)
                        .eq("organization_id",args.p_organization).gte("work_date_local",args.p_from).lte("work_date_local",args.p_to)
                        .eq("fixture_verified_branch",args.p_verified_branch);
                    }
                    if(name!=="tt_report_verified_branch"||args.p_organization!==org||args.p_branch!=="10000000-0000-4000-8000-000000000003")throw Error("unexpected filter");
                    return this.from("tt_calculated_timecards").select(columns,options)
                      .eq("organization_id",args.p_organization).gte("work_date_local",args.p_from).lte("work_date_local",args.p_to)
                      .eq("fixture_verified_branch",args.p_branch);
                  }};
                },from:(table)=>({
                  select:(columns,options)=>{
                    if(table==="organizations")return {eq:(key,value)=>({maybeSingle:async()=>{
                      if(key!=="id"||value!==org)throw Error("unexpected brand org");
                      return globalThis.attendanceBrandFailure ? {data:null,error:{message:"unavailable"}} : {data:{name:"Empresa sintética",logo_version:null}};
                    }})};
                    if(table==="tt_organization_settings")return {eq:()=>({maybeSingle:async()=>({data:{default_timezone:"UTC"}})})};
                    if(table==="ops_jobs"){
                      const filters={};
                      const query={
                        eq:(key,value)=>(filters[key]=value,query),
                        order:()=>query,
                        limit:async()=>{globalThis.attendanceRequestFilters=filters;return {data:globalThis.attendanceJobRows??[]};},
                      };
                      return query;
                    }
                    const checks={}; const order=[]; const selected={};
                    const q={
                      eq:(key,value)=>(checks[key]=value,q),
                      gte:(key,value)=>(checks[key]=value,q),
                      lte:(key,value)=>(checks[key+"_max"]=value,q),
                      order:(key)=>(order.push(key),q),
                      in:(key,value)=>(selected[key]=value,q),
                      limit:async limit=>{
                        const scenario=new URL(req.url).searchParams.get("fixturePresence")??"missing";
                        const event={work_session_id:"session-1",employee_id:"worker-1",client_punch_id:"entry-001",punch_type:"CLOCK_IN",
                          recorded_at_utc:"2026-11-15T12:00:00+00:00",received_at_utc:"2026-11-15T12:03:00+00:00",
                          iana_timezone:"America/Mexico_City",is_offline_sync:scenario==="offline"};
                        if(scenario==="bulk"){
                          if(checks.organization_id!==org||options?.count!=="exact")return {error:true};
                          if(table==="tt_time_punches_raw"){
                            const sessions=selected.work_session_id??[];
                            if(sessions.length>100||selected.punch_type?.join()!=="CLOCK_IN,CLOCK_OUT"||checks.verdict!=="ACCEPTED")return {error:true};
                            return {count:sessions.length,data:sessions.map(id=>({...event,work_session_id:id,client_punch_id:"entry-"+id}))};
                          }
                          if(table==="tt_presence_shield_evidence"){
                            const ids=selected.client_punch_id??[];
                            if(ids.length>100||selected.employee_id?.join()!=="worker-1")return {error:true};
                            return {count:ids.length,data:ids.map(id=>({...event,client_punch_id:id,
                              result:"VERIFIED",review_status:"NONE",tt_branches:{name:"Sucursal de evidencia"}}))};
                          }
                          if(table==="tt_calculated_timecards"){
                            return {count:1000,data:Array.from({length:Math.min(limit,1000)},(_,i)=>({
                              work_session_id:"session-"+i,employee_id:"worker-1",work_date_local:"2026-11-15",
                              status:"APPROVED",tt_employees:{employee_number:"0001",display_name:"Prueba $"+i},
                            }))};
                          }
                        }
                        if(table==="tt_time_punches_raw"){
                          if(checks.organization_id!==org||selected.punch_type?.join()!=="CLOCK_IN,CLOCK_OUT"||checks.verdict!=="ACCEPTED"||
                            selected.source?.join()!=="DEVICE,KIOSK"||selected.work_session_id?.join()!=="session-1")return {error:true};
                          if(scenario==="missing")return {data:[],count:0};
                          if(scenario==="truncated")return {data:[],count:1};
                          if(scenario==="ambiguous")return {data:[event,{...event,client_punch_id:"entry-002"}],count:2};
                          if(scenario==="with-exit"||scenario==="ambiguous-exit"||scenario==="exit-only"){
                            const exit={...event,punch_type:"CLOCK_OUT",client_punch_id:"exit-001",
                              recorded_at_utc:"2026-11-15T20:00:00+00:00",received_at_utc:"2026-11-15T20:01:00+00:00"};
                            if(scenario==="exit-only")return {data:[exit],count:1};
                            if(scenario==="ambiguous-exit")return {data:[event,exit,{...exit,client_punch_id:"exit-002"}],count:3};
                            return {data:[event,exit],count:2};
                          }
                          return {data:[event],count:1};
                        }
                        if(table==="tt_presence_shield_evidence"){
                          if(checks.organization_id!==org||selected.employee_id?.join()!=="worker-1"||
                            selected.client_punch_id?.join()!=="entry-001")return {error:true};
                          return {count:1,data:[{...event,
                            employee_id:scenario==="other"?"worker-2":event.employee_id,
                            recorded_at_utc:scenario==="different-time"?"2026-11-15T13:00:00+00:00":event.recorded_at_utc,
                            result:scenario==="provisional"?"PROVISIONAL":"VERIFIED",review_status:"CONFIRMED",
                            branch_id:"10000000-0000-4000-8000-000000000003",
                            tt_branches:{name:"Sucursal de evidencia"}}]};
                        }
                        if(table!=="tt_calculated_timecards"||options?.count!=="exact"||checks.organization_id!==org||
                           checks.work_date_local!=="2026-11-01"||checks.work_date_local_max!=="2026-11-30"||
                           order.join()!=="work_date_local,id")return {error:true};
                        if(new URL(req.url).searchParams.has("verifiedBranchId")&&!checks.fixture_verified_branch)return {error:true};
                        const employeeNumber=checks["tt_employees.employee_number"];
                        const rotation=checks["session.shift.rotation_plan_id"];
                        if(rotation && (!columns.includes("session_id_fkey!inner(")||!columns.includes("scheduled_shift_id_fkey!inner(")))return {error:true};
                        if((employeeNumber && employeeNumber!=="0001") || (rotation && rotation!=="10000000-0000-4000-8000-000000000004"))
                          return {data:[],count:0};
                        const branch=checks["session.shift.branch_id"];
                        const department=checks["tt_employees.department_id"];
                        if(branch || department){
                          if(branch && (!columns.includes("session_id_fkey!inner(")||!columns.includes("scheduled_shift_id_fkey!inner(")))return {error:true};
                          if(branch!=="10000000-0000-4000-8000-000000000001" ||
                             department!=="10000000-0000-4000-8000-000000000002")return {data:[],count:0};
                        }
                        if(checks.status==="NEEDS_REVIEW")return {data:Array.from({length:limit},()=>({
                          work_date_local:"2026-11-15",status:"NEEDS_REVIEW",
                          employee_id:"worker-1",work_session_id:"session-1",tt_employees:{display_name:"Prueba",employee_number:"0001"},
                        })),count:limit+1};
                        if(!checks.status)return {data:[],count:0};
                        if(checks.status==="CALCULATED")return {data:[],count:1};
                        return {count:1,data:[{employee_id:"worker-1",work_session_id:"session-1",work_date_local:"2026-11-15",status:"APPROVED",
                          worked_minutes:500,regular_minutes:480,overtime_minutes:20,
                          tt_employees:{display_name:"Prueba",employee_number:"0001",branch:{name:"Sucursal actual distinta"},department:{name:"Operaciones"}},
                          session:{shift:branch?{branch:{name:"Centro"}}:null}}]};
                      },
                    };
                    return q;
                  },
                })}}
              : {error:json({error:"FORBIDDEN"},403)};
          `,
          "attendance-history-server": `
            export const loadAttendanceHistory=async(actor,id)=>id==="self" || id==="unicode"
              ? {status:"ok",timeZone:"UTC",employee:{displayName:id==="unicode"?"李":"García",employeeNumber:"0001"},
                 history:{days:globalThis.attendanceSignoffs?[{date:"2026-11-01",timecardStatus:"CALCULATED",punches:[],shifts:[],exceptions:[],corrections:[],overtime:[]}]:[],signoffs:globalThis.attendanceSignoffs??[],summary:{workedMinutes:0,expectedMinutes:0,overtimeMinutes:0}}}
              : id==="large" ? {status:"error",code:"HISTORY_TOO_LARGE"} : {status:"forbidden"};
          `,
          "page-context": 'export const EXCEPTION_LABEL={}, PUNCH_LABEL={}, TT_DEFAULT_TIMEZONE="UTC";',
        }[path],
      }));
    },
  }],
});
const { GET, POST } = await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"));
function request({ org = "qa", employee = "self", format, from = "2026-11-01", scope, status, role, branchId, departmentId, presence, verifiedBranchId, employeeNumber, rotationPlanId, supervisorId, teamId, incidents } = {}) {
  const q = new URLSearchParams({ organizationId: org, employeeId: employee, desde: from, hasta: "2026-11-30" });
  if (format !== undefined) q.set("format", format);
  if (scope !== undefined) q.set("scope", scope);
  if (status !== undefined) q.set("status", status);
  if (role !== undefined) q.set("fixtureRole", role);
  if (branchId !== undefined) q.set("branchId", branchId);
  if (departmentId !== undefined) q.set("departmentId", departmentId);
  if (verifiedBranchId !== undefined) q.set("verifiedBranchId", verifiedBranchId);
  if (presence !== undefined) q.set("fixturePresence", presence);
  if (employeeNumber !== undefined) q.set("employeeNumber",employeeNumber);
  if (rotationPlanId !== undefined) q.set("rotationPlanId",rotationPlanId);
  if (supervisorId !== undefined) q.set("supervisorId",supervisorId);
  if (teamId !== undefined) q.set("teamId",teamId);
  if (incidents !== undefined) q.set("incidents",incidents);
  return GET(new Request("https://example.test/api/v1/timecards/history/export?" + q));
}

test("reuses existing CSV and serves native private downloads with a digest", async () => {
  const csv = await request();
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type"), /^text\/csv/);
  assert.match(await csv.text(), /^"Fecha","Turno programado"/);
  for (const [format,mime,magic] of [
    ["xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","PK"],
    ["pdf","application/pdf","%PDF"],
  ]) {
    const response = await request({ format });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), mime);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.match(response.headers.get("content-disposition"), new RegExp("\\." + format + '"$'));
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, magic.length).toString(), magic);
    assert.equal(response.headers.get("x-content-sha256"), createHash("sha256").update(bytes).digest("hex"));
  }
});

test("denies unauthorized scope and returns explicit errors without attachments", async () => {
  for (const [options, status] of [
    [{ org: "other", format: "xlsx" }, 403],
    [{ employee: "other", format: "pdf" }, 404],
    [{ employee: "large", format: "xlsx" }, 413],
    [{ format: "zip" }, 400],
    [{ from: "invalid", format: "xlsx" }, 400],
  ]) {
    const response = await request(options);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("content-disposition"), null);
  }
});


test("individual PDF route exports a name outside WinAnsi",async()=>{
  const response=await request({employee:"unicode",format:"pdf"});
  assert.equal(response.status,200);
  assert.equal(response.headers.get("content-type"),"application/pdf");
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.match(bytes.toString("latin1"),/^%PDF-/);
  assert.equal(response.headers.get("x-content-sha256"),createHash("sha256").update(bytes).digest("hex"));
});

test("organization export queries filtered stable results and renders CSV, Excel and PDF",async()=>{
  const options={scope:"organization",role:"admin",status:"APPROVED"};
  const csv=await request(options);
  assert.equal(csv.status,200);
  assert.match(await csv.text(),/"Prueba","0001","2026-11-15".*"500","480","20","Aprobada"/);
  for(const format of ["xlsx","pdf"]){
    const download=await request({...options,format});
    assert.equal(download.status,200);
    assert.ok(download.headers.get("x-content-sha256"));
  }
});

test("organization export denies non-admins and rejects oversized or short results",async()=>{
  for(const [options,code] of [
    [{},403], [{role:"admin",status:"unknown"},400],
    [{role:"admin",status:"NEEDS_REVIEW"},413], [{role:"admin",status:"CALCULATED"},413],
  ]){
    const response=await request({scope:"organization",...options});
    assert.equal(response.status,code);
    assert.equal(response.headers.get("content-disposition"),null);
  }
});


test("organization preview reports exact total and bounded sample without an attachment",async()=>{
  const response=await request({scope:"organization",role:"admin",format:"preview",status:"NEEDS_REVIEW"});
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  assert.equal(response.headers.get("content-disposition"),null);
  const result=await response.json();
  assert.equal(result.total,26);
  assert.equal(result.rows.length,25);
  assert.equal(result.rows[0][8],"Requiere revisión");
  assert.deepEqual(result.limits,{csv:1000,xlsx:1000,pdf:200});
});

test("preview denies unauthorized and incomplete queries, and supports empty results",async()=>{
  const options={scope:"organization",format:"preview"};
  assert.equal((await request(options)).status,403);
  assert.equal((await request({...options,org:"other",role:"admin"})).status,403);
  assert.equal((await request({...options,role:"admin",status:"CALCULATED"})).status,413);
  const empty=await request({...options,role:"admin"});
  assert.equal(empty.status,200);
  assert.deepEqual((await empty.json()).rows,[]);
});


test("applies branch to the linked schedule and department to current employee data", async()=>{
  const options={scope:"organization",role:"admin",format:"preview",status:"APPROVED",
    branchId:"10000000-0000-4000-8000-000000000001",departmentId:"10000000-0000-4000-8000-000000000002"};
  const result=await request(options);
  assert.equal(result.status,200);
  const {headers,rows,total}=await result.json();
  assert.equal(total,1);
  assert.deepEqual(headers.slice(9,11),["Sucursal del turno","Departamento actual"]);
  assert.deepEqual(rows[0].slice(9,12),["Centro","Operaciones","Departamento histórico"]);
  const csv=await request({...options,format:"csv"});
  assert.match(await csv.text(),/"Centro","Operaciones","Departamento histórico","Sin evidencia vinculada"/);
  const withoutShift=await request({...options,branchId:undefined,departmentId:undefined});
  assert.deepEqual((await withoutShift.json()).rows[0].slice(9,11),[null,"Operaciones"]);
  const unmatched=await request({...options,branchId:"10000000-0000-4000-8000-000000000099"});
  assert.equal((await unmatched.json()).total,0);
  assert.equal((await request({...options,branchId:"invalid"})).status,400);
  assert.equal((await request({...options,departmentId:"invalid"})).status,400);
});


test("reports the branch of matched, online entry evidence and preserves provisional state", async () => {
  const options={scope:"organization",role:"admin",format:"preview",status:"APPROVED"};
  for (const [presence,expected] of [
    ["verified",["Verificada","Sucursal de evidencia"]],
    ["provisional",["Provisional · revisión confirmada",null]],
    ["offline",["Sin evidencia vinculada",null]],
    ["other",["Sin evidencia vinculada",null]],
    ["different-time",["Sin evidencia vinculada",null]],
    ["ambiguous",["Entrada ambigua",null]],
  ]) {
    const response=await request({...options,presence});
    assert.equal(response.status,200);
    assert.deepEqual((await response.json()).rows[0].slice(12,14),expected);
  }
  const csv=await request({...options,format:"csv",presence:"verified"});
  assert.match(await csv.text(),/"Verificada","Sucursal de evidencia"/);
  const incomplete=await request({...options,format:"csv",presence:"truncated"});
  assert.equal(incomplete.status,503);
  assert.equal(incomplete.headers.get("content-disposition"),null);
});


test("enriches a 1000-card CSV in batches of at most 100 sessions", async()=>{
  const response=await request({scope:"organization",role:"admin",format:"csv",status:"APPROVED",presence:"bulk"});
  assert.equal(response.status,200);
  const csv=await response.text();
  assert.equal(csv.match(/"Verificada","Sucursal de evidencia"/g)?.length,1000);
  assert.match(csv,/"Prueba \$999"/);
});


test("verified branch uses the tenant-scoped SQL result for preview and export",async()=>{
  const options={scope:"organization",role:"admin",status:"APPROVED",presence:"verified",
    verifiedBranchId:"10000000-0000-4000-8000-000000000003"};
  const preview=await request({...options,format:"preview"});
  assert.equal(preview.status,200);
  assert.equal((await preview.json()).total,1);
  const csv=await request({...options,format:"csv"});
  assert.equal(csv.status,200);
  assert.match(await csv.text(),/"Verificada","Sucursal de evidencia"/);
  assert.equal((await request({...options,role:undefined})).status,403);
  assert.equal((await request({...options,verifiedBranchId:"invalid"})).status,400);
  assert.equal((await request({...options,presence:"provisional"})).status,503);
});


test("reports original capture time, server receipt and device timezone even without linked proof",async()=>{
  const options={scope:"organization",role:"admin",format:"preview",status:"APPROVED"};
  const times=["2026-11-15T12:00:00+00:00","2026-11-15T12:03:00+00:00","America/Mexico_City"];
  for(const presence of ["verified","offline","other","different-time"]){
    const response=await request({...options,presence});
    assert.equal(response.status,200);
    const {headers,rows}=await response.json();
    assert.deepEqual(headers.slice(14,17),["Entrada original UTC","Recepción de entrada UTC","Zona horaria de entrada"]);
    assert.deepEqual(rows[0].slice(14,17),times);
  }
  for(const presence of ["missing","ambiguous"]){
    const response=await request({...options,presence});
    assert.deepEqual((await response.json()).rows[0].slice(14,17),[null,null,null]);
  }
  const csv=await request({...options,format:"csv",presence:"verified"});
  assert.ok((await csv.text()).includes(times.map(value=>JSON.stringify(value)).join(",")));
});


test("keeps exit capture metadata separate from entry presence and rejects ambiguous exit metadata",async()=>{
  const options={scope:"organization",role:"admin",format:"preview",status:"APPROVED"};
  const times=["2026-11-15T20:00:00+00:00","2026-11-15T20:01:00+00:00","America/Mexico_City"];
  for(const presence of ["with-exit","exit-only","ambiguous-exit"]){
    const response=await request({...options,presence});
    assert.equal(response.status,200);
    const {headers,rows}=await response.json();
    assert.deepEqual(headers.slice(-3),["Salida original UTC","Recepción de salida UTC","Zona horaria de salida"]);
    assert.deepEqual(rows[0].slice(-3),presence==="ambiguous-exit"?[null,null,null]:times);
    assert.equal(rows[0][12],presence==="exit-only"?"Sin evidencia vinculada":"Verificada");
  }
});

test("queued requests require admin and scope both enqueue and status to the requester", async t => {
  const key="GARCILOGA_ATTENDANCE_REPORT_WORKER";
  const previous=process.env[key];
  t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
  const url="https://fixture.test/api/v1/timecards/history/export?organizationId=qa";
  const reportId="10000000-0000-4000-8000-000000000001";
  const request=(admin,body)=>new Request(url+(admin?"&fixtureRole=admin":""),{
    method:"POST",headers:{"Idempotency-Key":reportId},body:JSON.stringify(body),
  });
  const body={from:"2026-11-01",to:"2026-11-30",format:"xlsx",organizationId:"untrusted",employeeNumber:"0001",rotationPlanId:reportId,supervisorId:reportId,teamId:reportId};
  assert.equal((await POST(request(true,body))).status,503);
  process.env[key]="1";
  assert.equal((await POST(request(false,body))).status,403);
  assert.equal((await POST(request(true,{...body,branchId:"invalid"}))).status,400);
  assert.equal((await POST(request(true,body))).status,202);
  const enqueue=globalThis.attendanceEnqueue;
  assert.equal(enqueue.p_payload.organizationId,"qa");
  assert.equal(enqueue.p_payload.employeeNumber,"0001");
  assert.equal(enqueue.p_payload.rotationPlanId,reportId);
  assert.equal(enqueue.p_payload.supervisorId,reportId);
  assert.equal(enqueue.p_payload.teamId,reportId);
  assert.equal((await POST(request(true,{...body,employeeNumber:1}))).status,400);
  assert.equal(enqueue.p_actor,"fixture-admin");
  assert.equal((await POST(request(true,body))).status,202);
  assert.equal(globalThis.attendanceEnqueue.p_dedupe,enqueue.p_dedupe);
  const statusUrl=url+"&action=requests&reportId="+reportId;
  assert.equal((await GET(new Request(statusUrl))).status,403);
  assert.equal((await GET(new Request(statusUrl+"&fixtureRole=admin"))).status,404);
  assert.deepEqual(globalThis.attendanceRequestFilters,{
    kind:"attendance.report",created_by:"fixture-admin","payload->>organizationId":"qa",id:reportId,
  });
});

test("report file retrieval rechecks access and never reads unowned or unfinished archives", async () => {
  const url="https://fixture.test/api/v1/timecards/history/export?organizationId=qa&action=download&reportId=10000000-0000-4000-8000-000000000001";
  assert.equal((await GET(new Request(url))).status,403);
  assert.equal((await GET(new Request(url+"&fixtureRole=admin&part=0"))).status,400);
  assert.equal((await GET(new Request(url+"&fixtureRole=admin&part=1"))).status,404);
  globalThis.attendanceJobRows=[{state:"running",result:null}];
  try {
    assert.equal((await GET(new Request(url+"&fixtureRole=admin&part=1"))).status,409);
  } finally {
    delete globalThis.attendanceJobRows;
  }
  assert.deepEqual(globalThis.attendanceRequestFilters,{
    kind:"attendance.report",created_by:"fixture-admin","payload->>organizationId":"qa",id:"10000000-0000-4000-8000-000000000001",
  });
});

test("history exposes the published part count without the storage reference", async () => {
  const url="https://fixture.test/api/v1/timecards/history/export?organizationId=qa&fixtureRole=admin&action=requests";
  globalThis.attendanceJobRows=[{
    id:"ready",state:"succeeded",payload:{format:"xlsx",from:"2026-11-01",to:"2026-11-30"},
    result:{partCount:3,leaseId:"private",manifestSha256:"private"},
  },{
    id:"pending",state:"running",payload:{format:"pdf"},
    result:{partCount:10},
  }];
  try {
    const response=await GET(new Request(url));
    assert.equal(response.status,200);
    const {reports}=await response.json();
    assert.deepEqual(reports.map(report=>report.partCount),[3,null]);
    assert.doesNotMatch(JSON.stringify(reports),/private/);
  } finally {
    delete globalThis.attendanceJobRows;
  }
});

test("individual PDF uses stored signoff state and only offers paper signature fields for a matching review period", {
  skip:spawnSync("pdftotext",["-v"]).status!==0,
},async()=>{
  const period={startsOn:"2026-11-01",endsOn:"2026-11-30",periodStatus:"IN_REVIEW",status:"PENDING"};
  const directory=mkdtempSync(join(tmpdir(),"attendance-signoff-"));
  try {
    async function generate(signoff) {
      globalThis.attendanceSignoffs=[signoff];
      const response=await request({format:"pdf"});
      assert.equal(response.status,200);
      const filename=join(directory,"report.pdf");
      writeFileSync(filename,Buffer.from(await response.arrayBuffer()));
      const read=spawnSync("pdftotext",[filename,"-"],{encoding:"utf8",timeout:5000});
      assert.equal(read.status,0,read.stderr);
      return read.stdout;
    }
    assert.match(await generate(period),/Espacio de firma de la persona/);
    assert.doesNotMatch(await generate({...period,startsOn:"2026-10-31"}),/Espacio de firma/);
    const approved=await generate({...period,status:"SUPERVISOR_APPROVED",employeeSignedAt:"2026-11-30T10:00:00Z",
      supervisorApprovedAt:"2026-11-30T12:00:00Z"});
    assert.match(approved,/Firma de la persona registrada/);
    assert.match(approved,/Aprobación de supervisión registrada/);
    assert.doesNotMatch(approved,/Espacio de firma/);
    const disputed=await generate({...period,status:"DISPUTED",employeeSignedAt:"2026-11-30T10:00:00Z"});
    assert.match(disputed,/En disputa/);
    assert.doesNotMatch(disputed,/Firma de la persona registrada|Espacio de firma/);
    globalThis.attendanceBrandFailure=true;
    const unavailable=await request({format:"pdf"});
    assert.equal(unavailable.status,503);
    assert.deepEqual(await unavailable.json(),{error:"ATTENDANCE_PDF_BRAND_UNAVAILABLE"});
    assert.equal((await request({format:"xlsx"})).status,200);
  } finally {
    delete globalThis.attendanceSignoffs;
    delete globalThis.attendanceBrandFailure;
    rmSync(directory,{recursive:true,force:true});
  }
});

test("organization scope filters by the exact employee number and scheduled rotation before counting",async()=>{
  const rotationPlanId="10000000-0000-4000-8000-000000000004";
  const filters={scope:"organization",role:"admin",status:"APPROVED",employeeNumber:"0001",rotationPlanId};
  const preview=await request({...filters,format:"preview"});
  assert.equal(preview.status,200);
  assert.equal((await preview.json()).total,1);
  const file=await request({...filters,format:"csv"});
  assert.match(await file.text(),/"0001"/);
  assert.equal((await (await request({...filters,employeeNumber:"1",format:"preview"})).json()).total,0);
  assert.equal((await request({...filters,employeeNumber:"*",format:"preview"})).status,400);
  assert.equal((await request({...filters,rotationPlanId:"bad",format:"preview"})).status,400);
  assert.equal((await (await request({...filters,rotationPlanId:"10000000-0000-4000-8000-000000000005",format:"preview"})).json()).total,0);
});

test("current supervisor and team filters use tenant-scoped SQL before the report count",async()=>{
  const supervisorId="10000000-0000-4000-8000-000000000004";
  const teamId="10000000-0000-4000-8000-000000000005";
  const verifiedBranchId="10000000-0000-4000-8000-000000000003";
  const filters={scope:"organization",role:"admin",status:"APPROVED",format:"preview",supervisorId,teamId,verifiedBranchId,presence:"verified"};
  const response=await request(filters);
  assert.equal(response.status,200);
  assert.equal((await response.json()).total,1);
  assert.deepEqual(globalThis.attendanceScopeArgs,{
    p_organization:"qa",p_from:"2026-11-01",p_to:"2026-11-30",
    p_supervisor:supervisorId,p_team:teamId,p_verified_branch:verifiedBranchId,
  });
  assert.equal((await request({...filters,teamId:"bad"})).status,400);
  assert.equal((await request({...filters,role:"member"})).status,403);
});

test("pending incidents restrict the organization query before preview counting",async()=>{
  const options={scope:"organization",role:"admin",status:"APPROVED",format:"preview"};
  assert.equal((await request({...options,incidents:"PENDING"})).status,200);
  assert.equal(globalThis.attendanceScopeArgs.p_pending_incidents,true);
  assert.equal((await request({...options,incidents:"INVALID"})).status,400);
});
