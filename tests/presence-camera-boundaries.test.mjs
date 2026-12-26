import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import jsQR from "jsqr";
import {readPresenceToken} from "../lib/time-tracking/presence-qr.ts";
import {qrModules} from "../lib/time-tracking/qr-matrix.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const TOKEN="0f8fad5b-d9cb-469f-a165-70867728950e",SITE="https://garciloga.com";

test("lee el QR real de la pantalla de sucursal, igual que lo haría un teléfono sin lector propio",()=>{
  const url=SITE+"/p/"+TOKEN,modules=qrModules(url),scale=6,quiet=4,size=(modules.length+quiet*2)*scale;
  const pixels=new Uint8ClampedArray(size*size*4).fill(255);
  modules.forEach((row,y)=>[...row].forEach((dark,x)=>{
    if(!dark)return;
    for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
      const i=(((y+quiet)*scale+dy)*size+(x+quiet)*scale+dx)*4;pixels[i]=pixels[i+1]=pixels[i+2]=0;
    }
  }));
  const code=jsQR(pixels,size,size,{inversionAttempts:"dontInvert"});
  assert.equal(code?.data,url);
  assert.equal(readPresenceToken(code.data,SITE),TOKEN);
});
test("solo acepta QR de presencia de Garciloga",()=>{
  assert.equal(readPresenceToken(TOKEN,SITE),TOKEN);
  assert.equal(readPresenceToken(SITE+"/asistencia?presenceToken="+TOKEN,SITE),TOKEN);
  assert.equal(readPresenceToken(SITE+"/p/"+TOKEN,"https://www.garciloga.com"),TOKEN);
  for(const bad of ["https://otro.example/p/"+TOKEN,"http://garciloga.com/p/"+TOKEN,SITE+"/p/123",SITE+"/x/"+TOKEN,"/p/"+TOKEN,"javascript:alert(1)","hola",""])
    assert.equal(readPresenceToken(bad,SITE),null,bad);
});
test("el sitio permite pedir cámara y ubicación; sin eso el fichaje con QR no puede funcionar",()=>{
  const config=read("next.config.ts");
  assert.match(config,/"Permissions-Policy", value: "camera=\(self\), microphone=\(\), geolocation=\(self\)"/);
  assert.equal(config.split('"Permissions-Policy"').length-1,1);
});
test("entrada y salida abren la cámara cuando la empresa lo pide",()=>{
  const ui=read("app/asistencia/checada.tsx");
  assert.ok(ui.includes('(type === "CLOCK_IN" || type === "CLOCK_OUT") && !scanned && navigator.onLine'));
  assert.ok(!ui.includes('new URLSearchParams(window.location.search).get("presenceToken")'));
  // Tres vistas del reloj: completa, compacta de escritorio y Horizonte en el móvil.
  assert.equal(ui.split("{scanner}").length-1,3);
});
test("la cámara se libera al cancelar y hay lector para dispositivos sin BarcodeDetector",()=>{
  const camera=read("app/asistencia/presence-camera.tsx");
  assert.ok(camera.includes('stream?.getTracks().forEach(track => track.stop())'));
  assert.ok(camera.includes('if (document.hidden)'));
  assert.ok(camera.includes('import("jsqr")'));
});
test("el servidor comprueba la salida, pero nunca la rechaza: queda en revisión",()=>{
  const api=read("app/api/v1/punches/route.ts"),shield=read("lib/time-tracking/presence-shield.ts");
  assert.ok(api.includes('p.type!=="CLOCK_IN"&&p.type!=="CLOCK_OUT"'));
  assert.ok(api.includes('if(site.kind==="BLOCKED"&&!isExit)return'));
  assert.ok(api.includes('isExit?exitForReview(checked):checked'));
  const fn=new Function("return "+shield.match(/exitForReview=\(proof:PresenceResult\):PresenceResult=>([\s\S]*?);\n/)[1].replace(/^/,"proof=>"))();
  const blocked={result:"BLOCKED",reason:"PRESENCE_OUTSIDE_RADIUS",challengeToken:"x"};
  assert.deepEqual(fn(blocked),{result:"PROVISIONAL",reason:"EXIT_PRESENCE_OUTSIDE_RADIUS",challengeToken:null});
  const verified={result:"VERIFIED",reason:"GPS_QR_VERIFIED",challengeToken:"x"};
  assert.equal(fn(verified),verified);
  assert.ok(read("lib/time-tracking/server.ts").includes('.in("punch_type",["CLOCK_IN","CLOCK_OUT"])'));
});
