import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {buildHistory,parseRange,historyCsvRows} from "../lib/time-tracking/attendance-history.ts";
import {toCsv} from "../lib/crm-csv.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

// --- Permisos: se ejecuta el canAccessEmployeeAttendance REAL con un cliente falso ---------------
// Se retira solo el `import "server-only"` y el import de ./server (UUID); la lógica queda intacta.
const src=read("lib/time-tracking/employee-attendance-access.ts")
  .replace('import "server-only";','')
  .replace(/import type \{ TtActor \} from "\.\/server";/,'type TtActor=any;')
  .replace(/import \{ isUuid \} from "\.\/server";/,'const isUuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);');
const dir=mkdtempSync(join(tmpdir(),"att-access-"));
writeFileSync(join(dir,"access.ts"),src);
const {canAccessEmployeeAttendance}=await import(pathToFileURL(join(dir,"access.ts")).href);

const ORG="00000000-0000-4000-8000-000000000001",OTHER="00000000-0000-4000-8000-000000000002";
const id=n=>"11111111-1111-4111-8111-"+String(n).padStart(12,"0");
// Directorio: empleados por (organización, id) y reportes directos por (organización, user, líder)
const employees=[
 {id:id(1),org:ORG,user_id:"u-self",active:true},      // empleado propio
 {id:id(2),org:ORG,user_id:"u-report",active:true},    // reporte del líder
 {id:id(3),org:ORG,user_id:"u-peer",active:true},      // otro, sin relación con el líder
 {id:id(4),org:ORG,user_id:"u-ex",active:false},       // exempleado (baja)
 {id:id(5),org:OTHER,user_id:"u-foreign",active:true}, // otra empresa
];
const memberships=[{org:ORG,user_id:"u-report",reports_to:"u-lead",active:true},{org:ORG,user_id:"u-ex",reports_to:"u-lead",active:false}];
function fakeAdmin({failEmployee=false}={}){
  return {from(table){
    const f={};
    const q={select(){return q},eq(k,v){f[k]=v;return q},
      async maybeSingle(){
        if(table==="tt_employees"){
          if(failEmployee)return {data:null,error:{message:"boom"}};
          const e=employees.find(x=>x.org===f.organization_id&&x.id===f.id);
          return {data:e?{id:e.id,user_id:e.user_id,active:e.active}:null,error:null};
        }
        const m=memberships.find(x=>x.org===f.organization_id&&x.user_id===f.user_id&&x.reports_to===f.reports_to&&x.active===f.active);
        return {data:m?{user_id:m.user_id}:null,error:null};
      }};
    return q;
  }};
}
const actor=(o)=>({admin:fakeAdmin(),org:ORG,...o});
const employee=actor({userId:"u-self",employeeId:id(1),isManager:false,isAdmin:false});
const leader=actor({userId:"u-lead",employeeId:id(9),isManager:true,isAdmin:false});
const admin=actor({userId:"u-admin",employeeId:id(8),isManager:true,isAdmin:true});

test("empleado: solo el suyo",async()=>{
  assert.equal(await canAccessEmployeeAttendance(employee,id(1)),true);
  for(const n of [2,3,4,5])assert.equal(await canAccessEmployeeAttendance(employee,id(n)),false,"empleado "+n);
});
test("líder: solo reportes directos activos",async()=>{
  assert.equal(await canAccessEmployeeAttendance(leader,id(2)),true);
  assert.equal(await canAccessEmployeeAttendance(leader,id(3)),false,"sin relación directa");
  assert.equal(await canAccessEmployeeAttendance(leader,id(4)),false,"exempleado");
  assert.equal(await canAccessEmployeeAttendance(leader,id(5)),false,"otra empresa");
});
test("admin/RR. HH.: toda la empresa incluidos exempleados, nunca otra empresa",async()=>{
  for(const n of [1,2,3,4])assert.equal(await canAccessEmployeeAttendance(admin,id(n)),true,"empleado "+n);
  assert.equal(await canAccessEmployeeAttendance(admin,id(5)),false,"otra empresa");
});
test("falla cerrado: id inválido o error de consulta",async()=>{
  assert.equal(await canAccessEmployeeAttendance(admin,"no-uuid"),false);
  assert.equal(await canAccessEmployeeAttendance(admin,undefined),false);
  assert.equal(await canAccessEmployeeAttendance({...admin,admin:fakeAdmin({failEmployee:true})},id(2)),false);
});
test("la página, el CSV y el cargador usan el mismo control y no se saltan el guard",()=>{
  const server=read("lib/time-tracking/attendance-history-server.ts");
  assert.match(server,/await canAccessEmployeeAttendance\(actor, targetEmployeeId\)\)\) return \{ status: "forbidden" \}/);
  assert.match(server,/readEmploymentGuard\(admin, org, emp\)/);
  assert.match(server,/\.eq\("tenant_id", org\)\.eq\("employee_id", employeeId\)/);
  const route=read("app/api/v1/timecards/history/export/route.ts");
  assert.match(route,/loadAttendanceHistory\(a,/);
  assert.match(route,/status==="forbidden"\)return json\(\{error:"NOT_FOUND"\},404\)/);
  assert.match(route,/csvResponse\(/);
  const page=read("app/asistencia/historial/page.tsx");
  assert.match(page,/result\?\.status==="forbidden"\)notFound\(\)/);
  assert.doesNotMatch(page,/\.insert\(|\.update\(|\.delete\(|\.upsert\(/,"solo lectura");
});

// --- Vigencia contractual -------------------------------------------------------------------
const TZ="America/Mexico_City";
const covers=(start,end)=>({covers:d=>d>=start&&(!end||d<=end)});
const shift=(date,status="SCHEDULED")=>({startUtc:date+"T15:00:00Z",endUtc:date+"T23:00:00Z",expectedBreakMinutes:60,status}); // 9–17 h CDMX
const base=o=>({from:"2026-11-01",to:"2026-11-30",today:"2026-11-20",timeZone:TZ,employment:covers("2026-01-01",null),
  shifts:[],punches:[],timecards:[],exceptions:[],corrections:[],overtime:[],leaves:[],signoffs:[],names:new Map(),...o});

test("sin horas previstas ni saldo negativo antes del ingreso",()=>{
  const h=buildHistory(base({employment:covers("2026-11-10",null),shifts:[shift("2026-11-03"),shift("2026-11-12")]}));
  assert.deepEqual(h.days.map(d=>d.date),["2026-11-12"]);
  assert.equal(h.summary.expectedMinutes,420);
  assert.equal(h.summary.balanceMinutes,-420); // solo el día cubierto (ya cerrado) cuenta
});
test("sin horas previstas después de la baja; lo trabajado fuera de vigencia no se contabiliza pero se informa",()=>{
  const h=buildHistory(base({employment:covers("2026-01-01","2026-11-10"),
    shifts:[shift("2026-11-05"),shift("2026-11-17")],
    timecards:[{id:"c1",date:"2026-11-17",workedMinutes:480,overtimeMinutes:0,status:"CALCULATED",approvedBy:null,approvedAt:null}]}));
  assert.deepEqual(h.days.map(d=>d.date),["2026-11-05"]);
  assert.equal(h.summary.expectedMinutes,420);
  assert.equal(h.summary.workedMinutes,0);
  assert.equal(h.summary.recordsOutsideEmployment,1);
});
test("hoy y el futuro no generan saldo negativo; ON_LEAVE y CANCELLED no generan horas previstas",()=>{
  const h=buildHistory(base({shifts:[shift("2026-11-20"),shift("2026-11-25"),shift("2026-11-18","ON_LEAVE"),shift("2026-11-19","CANCELLED")]}));
  assert.equal(h.summary.balanceMinutes,0);
  assert.equal(h.summary.expectedMinutes,840);
});
test("contenido diario: marcas con origen, extra con estado, anomalía resuelta, corrección con revisor y firma",()=>{
  const names=new Map([["u-boss","Ana Líder"]]);
  const h=buildHistory(base({names,shifts:[shift("2026-11-05")],
    punches:[{id:"p1",type:"CLOCK_IN",breakKind:null,atUtc:"2026-11-05T15:20:00Z",source:"KIOSK"},{id:"p2",type:"CLOCK_OUT",breakKind:null,atUtc:"2026-11-05T23:05:00Z",source:"CORRECTION"}],
    timecards:[{id:"c",date:"2026-11-05",workedMinutes:440,overtimeMinutes:0,status:"APPROVED",approvedBy:"u-boss",approvedAt:"2026-11-06T10:00:00Z"}],
    exceptions:[{id:"e",type:"LATE_ARRIVAL",severity:"LOW",atUtc:"2026-11-05T15:20:00Z",resolution:"EXCUSED",resolvedBy:"u-boss",resolvedAt:"2026-11-06T09:00:00Z",comment:null}],
    corrections:[{id:"k",punchType:"CLOCK_OUT",requestedAtUtc:"2026-11-05T23:05:00Z",reason:"FORGOT_PUNCH",status:"APPROVED",requestedBy:"u-x",createdAt:"2026-11-05T23:30:00Z",reviewedBy:"u-boss",reviewedAt:"2026-11-06T08:00:00Z",reviewComment:null}],
    overtime:[{id:"o",date:"2026-11-05",requestedMinutes:60,status:"PENDING",createdAt:"2026-11-05T23:40:00Z",decidedAt:null,decidedBy:null}],
    signoffs:[{periodId:"p",startsOn:"2026-11-01",endsOn:"2026-11-15",periodStatus:"OPEN",status:"EMPLOYEE_SIGNED",employeeSignedAt:"2026-11-16T10:00:00Z",supervisorApprovedAt:null}]}));
  const d=h.days[0];
  assert.deepEqual(d.punches.map(p=>p.source),["KIOSK","CORRECTION"]);
  assert.equal(d.exceptions[0].resolvedByName,"Ana Líder");
  assert.equal(d.corrections[0].reviewedByName,"Ana Líder");
  assert.equal(d.corrections[0].requestedByName,"Responsable");
  assert.equal(h.summary.lateCount,1);
  assert.equal(h.summary.overtimePending,60);
  assert.equal(h.summary.correctionsApproved,1);
  assert.equal(h.signoffs.length,1);
});
test("ausencias: solo aprobadas cuentan; rechazadas no aparecen",()=>{
  const h=buildHistory(base({leaves:[
    {id:"a",start:"2026-11-02",end:"2026-11-03",status:"APPROVED",policyName:"Vacaciones / permiso",units:2},
    {id:"b",start:"2026-11-09",end:"2026-11-09",status:"REJECTED",policyName:"Vacaciones / permiso",units:1}]}));
  assert.equal(h.summary.leaveDays,2);
  assert.equal(h.days.length,2);
});

test("rango: máximo 62 días y fechas reales",()=>{
  assert.ok(parseRange("2026-11-01","2026-11-30"));
  assert.equal(parseRange("2026-11-30","2026-11-01"),null);
  assert.equal(parseRange("2026-01-01","2026-12-31"),null);
  assert.equal(parseRange("2026-02-30","2026-03-01"),null);
  assert.equal(parseRange(undefined,"2026-03-01"),null);
});

test("CSV neutraliza fórmulas en cualquier celda",()=>{
  const h=buildHistory(base({shifts:[shift("2026-11-05")],
    corrections:[{id:"k",punchType:"CLOCK_IN",requestedAtUtc:"2026-11-05T15:00:00Z",reason:"OTHER",status:"APPROVED",requestedBy:"u1",createdAt:"2026-11-05T16:00:00Z",reviewedBy:"u2",reviewedAt:null,reviewComment:null}],
    names:new Map([["u2","=HYPERLINK(\"http://x\")"]])}));
  const csv=toCsv(historyCsvRows(h,TZ,{punch:{CLOCK_IN:"Entrada"},exception:{}}));
  assert.doesNotMatch(csv,/(^|,)"[=+@-]/m);
  assert.match(csv,/'=HYPERLINK|\(Aprobada, =HYPERLINK/);
  const direct=toCsv([["=1+1","+cmd","@x","-5","\t=1"]]);
  assert.match(direct,/"'=1\+1","'\+cmd","'@x","'-5","'\t=1"/);
});
