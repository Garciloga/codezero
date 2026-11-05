import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const load=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const paths=[
 "app/api/v1/leave/payroll/concepts/route.ts",
 "app/api/v1/leave/payroll/handoff/route.ts",
 "app/api/v1/leave/payroll/packets/route.ts",
 "app/api/v1/leave/payroll/periods/route.ts",
 "app/api/v1/leave/payroll/packets/[id]/route.ts",
 "app/api/v1/leave/payroll/packets/[id]/review/route.ts",
 "app/api/v1/leave/payroll/packets/[id]/concepts/route.ts",
 "app/api/v1/leave/payroll/packets/[id]/concepts/review/route.ts",
 "app/api/v1/leave/payroll/packets/[id]/transfer/route.ts",
 "app/api/v1/leave/payroll/packets/[id]/transfer/attest/route.ts"
];
test("all nonoffered payroll HTTP handlers are hard disabled before processing requests",()=>{
 for(const path of paths){
  const src=load(path);
  const handlers=[...src.matchAll(/export async function (?:GET|POST|PUT|PATCH|DELETE)\(/g)];
  const guards=[...src.matchAll(/return json\(\{error:"MODULE_NOT_OFFERED"\},404\);/g)];
  assert.ok(handlers.length>0,path+" has no handler");
  assert.equal(guards.length,handlers.length,path+" misses a 404 guard");
  const firstGuard=src.indexOf('return json({error:"MODULE_NOT_OFFERED"},404);');
  const firstAuth=src.indexOf("ttActor(",firstGuard);
  assert.ok(firstGuard>=0&&(firstAuth<0||firstGuard<firstAuth),path+" guard must run first");
 }
});
test("Time Off administration does not show or fetch payroll screens",()=>{
 const panel=load("app/asistencia/ausencias/admin-panel.tsx");
 assert.doesNotMatch(panel,/LeavePayrollPackets|HANDOFF_STATUS|\/api\/v1\/leave\/payroll/);
 assert.match(panel,/LeaveManagerReassignment/);
});
