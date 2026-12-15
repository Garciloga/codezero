import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("both boundary actions require an in-app scan when presence is enabled",()=>{
  const ui=read("app/asistencia/checada.tsx");
  assert.ok(ui.includes('type==="CLOCK_IN"||type==="CLOCK_OUT"'));
  assert.ok(ui.includes('boundary&&presenceEnabled&&!scannedToken'));
  assert.ok(ui.includes('presenceToken=scannedToken??null'));
  assert.ok(!ui.includes('new URLSearchParams(window.location.search).get("presenceToken")'));
  assert.equal(ui.split("{scanner}").length-1,2);
});
test("camera is live and local, and cancellation releases tracks",()=>{
  const camera=read("app/asistencia/presence-camera.tsx");
  assert.ok(camera.includes("navigator.mediaDevices.getUserMedia"));
  assert.ok(camera.includes('facingMode:{ideal:"environment"}'));
  assert.ok(camera.includes('url.origin!==window.location.origin'));
  assert.ok(camera.includes('stream?.getTracks().forEach(t=>t.stop())'));
  assert.ok(camera.includes('if(document.hidden)close()'));
});
test("server checks QR on both entry and exit and flags provisional exits",()=>{
  const api=read("app/api/v1/punches/route.ts");
  assert.ok(api.includes('p.type!=="CLOCK_IN"&&p.type!=="CLOCK_OUT"'));
  assert.ok(api.includes('if(recorded.result==="BLOCKED")'));
  assert.ok(api.includes('token:p.presenceToken'));
  assert.ok(read("lib/time-tracking/server.ts").includes('.in("punch_type",["CLOCK_IN","CLOCK_OUT"])'));
});
