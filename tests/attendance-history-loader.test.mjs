import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {pathToFileURL} from "node:url";

// Se ejecuta el cargador REAL (y su control de acceso y guard de vigencia reales) con un cliente falso.
// Solo se retira `server-only`, se tipan los imports de servidor y se añade ".ts" a los imports relativos.
const root=new URL("../",import.meta.url);
const tmp=mkdtempSync(join(tmpdir(),"att-loader-"));
function port(rel){
  let t=readFileSync(new URL(rel,root),"utf8");
  t=t.replace('import "server-only";',"")
   .replace(/import \{createAdminSupabase\} from "\.\.\/admin";/,"")
   .replace(/type Admin=ReturnType<typeof createAdminSupabase>;/,"type Admin=any;")
   .replace(/import type \{ TtActor \} from "\.\/server";/,"type TtActor=any;")
   .replace(/import \{ isUuid \} from "\.\/server";/,'const isUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);')
   .replace(/(from\s+")(\.{1,2}\/[^"]*?)(?<!\.ts)(")/g,(m,a,b,c)=>a+b+".ts"+c);
  const out=join(tmp,rel);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,t);
}
for(const f of ["lib/time-tracking/attendance-history-server.ts","lib/time-tracking/attendance-history.ts","lib/time-tracking/employee-attendance-access.ts",
  "lib/time-tracking/time.ts","lib/time-tracking/types.ts","lib/hr/employment-window-server.ts","lib/hr/employment-dates.ts","lib/hr/employee-contracts.ts"])port(f);
const {loadAttendanceHistory}=await import(pathToFileURL(join(tmp,"lib/time-tracking/attendance-history-server.ts")).href);

const ORG="00000000-0000-4000-8000-000000000001";
const EMP="11111111-1111-4111-8111-000000000002";
const RANGE={from:"2026-11-01",to:"2026-11-30"};
const NOW=new Date("2026-11-20T18:00:00Z");

function makeAdmin({tables={},fail=null,rows={}}={}){
  const calls=[];
  const data={
    tt_employees:{id:EMP,user_id:"u-report",display_name:"Rita Reporte",employee_number:"E-2",active:true,hired_on:"2026-01-01",terminated_on:null,timezone:null,branch_id:null},
    tt_shifts_scheduled:[{start_utc:"2026-11-05T15:00:00Z",end_utc:"2026-11-05T23:00:00Z",expected_break_minutes:60,status:"SCHEDULED"}],
    tt_time_punches_raw:[{id:"p1",punch_type:"CLOCK_IN",break_kind:null,recorded_at_utc:"2026-11-05T15:02:00Z",source:"KIOSK"}],
    tt_calculated_timecards:[{id:"c1",work_date_local:"2026-11-05",worked_minutes:420,overtime_minutes:0,status:"CALCULATED",approved_by:null,approved_at:null}],
    tt_attendance_exceptions:[],tt_correction_requests:[],tt_overtime_requests:[],leave_requests:[],
    tt_payroll_periods:[{id:"per1",branch_id:null,starts_on:"2026-11-01",ends_on:"2026-11-15",status:"OPEN"}],
    tt_employee_period_signoffs:[],tt_overtime_approval_steps:[],hr_employee_contracts:[],organization_memberships:[],...tables};
  const from=table=>{
    const f={};let single=false;
    const run=()=>{
      calls.push({table,f:{...f}});
      if(fail===table)return {data:null,error:{message:"boom"}};
      let d=table in rows?rows[table]:data[table];
      if(single)return {data:Array.isArray(d)?d[0]??null:d??null,error:null};
      return {data:Array.isArray(d)?d:[d],error:null};
    };
    const q=new Proxy({},{get:(_,k)=>{
      if(k==="then")return (res,rej)=>Promise.resolve(run()).then(res,rej);
      if(k==="maybeSingle")return ()=>{single=true;return Promise.resolve(run())};
      return (...a)=>{if(["eq","gte","lte","lt","neq","in"].includes(k))f[k+":"+a[0]]=a[1];return q};
    }});
    return q;
  };
  return {from,calls};
}
const actor=(admin,o={})=>({admin,userId:"u-admin",org:ORG,role:"admin",employeeId:"11111111-1111-4111-8111-000000000008",isManager:true,isAdmin:true,...o});

test("carga correcta: todas las consultas están acotadas por organización y empleado",async()=>{
  const admin=makeAdmin();
  const r=await loadAttendanceHistory(actor(admin),EMP,RANGE,"America/Mexico_City",NOW);
  assert.equal(r.status,"ok");
  assert.equal(r.history.summary.workedMinutes,420);
  assert.equal(r.history.summary.expectedMinutes,420);
  const scoped=["tt_shifts_scheduled","tt_time_punches_raw","tt_calculated_timecards","tt_attendance_exceptions","tt_correction_requests","tt_overtime_requests"];
  for(const t of scoped){
    const c=admin.calls.find(x=>x.table===t);
    assert.ok(c,t);
    assert.equal(c.f["eq:organization_id"],ORG,t);
    assert.equal(c.f["eq:employee_id"],EMP,t);
  }
  const leave=admin.calls.find(x=>x.table==="leave_requests");
  assert.equal(leave.f["eq:tenant_id"],ORG);assert.equal(leave.f["eq:employee_id"],EMP);
});

test("periodo sin registro de firma aparece como NONE",async()=>{
  const r=await loadAttendanceHistory(actor(makeAdmin()),EMP,RANGE,"America/Mexico_City",NOW);
  assert.equal(r.history.signoffs.length,1);
  assert.equal(r.history.signoffs[0].status,"NONE");
});

test("periodo de otra sucursal no se muestra",async()=>{
  const admin=makeAdmin({tables:{tt_payroll_periods:[{id:"x",branch_id:"b-otra",starts_on:"2026-11-01",ends_on:"2026-11-15",status:"OPEN"}]}});
  const r=await loadAttendanceHistory(actor(admin),EMP,RANGE,"America/Mexico_City",NOW);
  assert.equal(r.history.signoffs.length,0);
});

test("cualquier error de consulta => error, nunca ceros",async()=>{
  for(const t of ["tt_shifts_scheduled","tt_time_punches_raw","tt_calculated_timecards","tt_attendance_exceptions","tt_correction_requests","tt_overtime_requests","leave_requests","tt_payroll_periods"]){
    const r=await loadAttendanceHistory(actor(makeAdmin({fail:t})),EMP,RANGE,"America/Mexico_City",NOW);
    assert.equal(r.status,"error",t);
    assert.equal(r.code,"HISTORY_QUERY_FAILED",t);
    assert.equal(r.history,undefined,t);
  }
});

test("resultado truncado (>= límite) => error HISTORY_TOO_LARGE",async()=>{
  const many=Array.from({length:1000},(_,i)=>({id:"p"+i,punch_type:"CLOCK_IN",break_kind:null,recorded_at_utc:"2026-11-05T15:02:00Z",source:"DEVICE"}));
  const r=await loadAttendanceHistory(actor(makeAdmin({rows:{tt_time_punches_raw:many}})),EMP,RANGE,"America/Mexico_City",NOW);
  assert.deepEqual([r.status,r.code],["error","HISTORY_TOO_LARGE"]);
});

test("si se alcanza el límite de periodos, no se omiten firmas silenciosamente",async()=>{
  const periods=Array.from({length:100},(_,i)=>({id:"period-"+i}));
  const r=await loadAttendanceHistory(actor(makeAdmin({rows:{tt_payroll_periods:periods}})),EMP,RANGE,"America/Mexico_City",NOW);
  assert.deepEqual([r.status,r.code],["error","HISTORY_TOO_LARGE"]);
});

test("error al resolver la vigencia contractual => error (no se asume vigencia)",async()=>{
  const r=await loadAttendanceHistory(actor(makeAdmin({fail:"hr_employee_contracts"})),EMP,RANGE,"America/Mexico_City",NOW);
  assert.deepEqual([r.status,r.code],["error","EMPLOYMENT_WINDOW_UNAVAILABLE"]);
});

test("sin acceso => forbidden y no se consulta ninguna tabla de asistencia",async()=>{
  const admin=makeAdmin({rows:{tt_employees:null}});
  const r=await loadAttendanceHistory(actor(admin),EMP,RANGE,"America/Mexico_City",NOW);
  assert.equal(r.status,"forbidden");
  assert.ok(admin.calls.every(c=>c.table==="tt_employees"));
  const lead=makeAdmin({rows:{organization_memberships:null}});
  const r2=await loadAttendanceHistory(actor(lead,{isAdmin:false}),EMP,RANGE,"America/Mexico_City",NOW);
  assert.equal(r2.status,"forbidden");
  assert.ok(lead.calls.every(c=>["tt_employees","organization_memberships"].includes(c.table)));
});

test("vigencia: tras la baja no hay horas previstas aunque haya turnos",async()=>{
  const admin=makeAdmin({tables:{tt_employees:{id:EMP,user_id:"u-report",display_name:"Rita",employee_number:"E-2",active:false,hired_on:"2026-01-01",terminated_on:"2026-11-03",timezone:null,branch_id:null}}});
  const r=await loadAttendanceHistory(actor(admin),EMP,RANGE,"America/Mexico_City",NOW);
  assert.equal(r.status,"ok");
  assert.equal(r.history.summary.expectedMinutes,0);
  assert.equal(r.history.summary.workedMinutes,0);
  assert.equal(r.history.summary.balanceMinutes,0);
  assert.ok(r.history.summary.recordsOutsideEmployment>=1);
});
