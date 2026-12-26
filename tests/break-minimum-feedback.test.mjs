import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {computeShiftStatus} from "../lib/time-tracking/proactive.ts";
import {offlineBreakLock} from "../lib/time-tracking/break-lock.ts";
import {POLICY_PRESETS} from "../lib/time-tracking/policy.ts";

const ui=readFileSync(new URL("../app/asistencia/checada.tsx",import.meta.url),"utf8");

test("el aviso de descanso mínimo trae la hora exacta y desaparece al cumplirse",()=>{
  const policy=Object.values(POLICY_PRESETS).find(p=>p.breakMeal.types.some(b=>b.code==="COMIDA"));
  const status=nowUtc=>computeShiftStatus({nowUtc,state:"ON_MEAL",policy,shift:null,clockInUtc:"2026-12-22T15:00:05Z",
    currentSegmentStartUtc:"2026-12-22T15:00:00Z",mealTakenCodes:[],workedMinutesSoFar:0,
    weekToDate:{workedMinutes:0,overtimeMinutes:0,doubleMinutesUsed:0},currentBreakCode:"COMIDA"}).alerts.find(a=>a.code==="BREAK_LOCKOUT");
  assert.equal(Date.parse(status("2026-12-22T15:01:00Z").dueAtUtc),Date.parse("2026-12-22T15:30:00Z"));
  assert.equal(status("2026-12-22T15:30:00Z"),undefined);
});

test("la checada explica la espera junto al botón y no se queda bloqueada por el permiso de ubicación",()=>{
  assert.equal(ui.match(/disabled=\{busy \|\| resumeLocked\} onClick=\{\(\) => punch\("BREAK_END"\)\}/g)?.length,2);
  assert.ok(ui.includes("Podrás reanudar a las"));
  const compact=ui.slice(ui.indexOf("if (compact) return"),ui.indexOf("<JornadaBento>"));
  assert.ok(compact.includes("{msg.text}"),"el resultado de la marca va junto a los botones");
  assert.match(ui,/await within\(scanned\?\.geo \?\? position\(\)/);
});

test("sin conexión, la pausa también queda bloqueada hasta cumplir el mínimo",()=>{
  const rules=[{code:"COMIDA",kind:"UNPAID_MEAL",minMinutes:30,lockoutEarlyReturn:true},{code:"REST",kind:"PAID_REST",minMinutes:10,lockoutEarlyReturn:false}];
  const at="2026-12-22T15:00:00.000Z";
  assert.equal(offlineBreakLock(rules,{recordedAtUtc:at,breakCode:"COMIDA",breakKind:"UNPAID_MEAL"})[0].dueAtUtc,"2026-12-22T15:30:00.000Z");
  assert.deepEqual(offlineBreakLock(rules,{recordedAtUtc:at,breakCode:"REST",breakKind:"PAID_REST"}),[]);
  assert.ok(ui.includes('type === "BREAK_START" ? offlineBreakLock('));
});
