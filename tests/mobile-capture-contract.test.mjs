import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const src=readFileSync(new URL("../app/mobile/mobile-video-recorder.tsx",import.meta.url),"utf8");
const toolkit=readFileSync(new URL("../app/mobile/mobile-toolkit.tsx",import.meta.url),"utf8");

test("Simulations record video only, with explicit consent and duration/size limits",()=>{
  assert.match(src,/navigator\.mediaDevices\.getUserMedia\(\{audio:false,video:/);
  assert.match(src,/const MAX_MS=60_000/);
  assert.match(src,/const MAX_BYTES=25\*1024\*1024/);
  assert.match(src,/recorder\.start\(1000\)/);
  assert.match(src,/timerRef\.current=setTimeout\(stop,MAX_MS\)/);
  assert.match(src,/total>MAX_BYTES/);
  assert.match(src,/video\/webm/);
  assert.match(src,/video\/mp4/);
  assert.match(toolkit,/<MobileVideoRecorder\/>/);
});

test("Local simulation cleans up camera and object URLs without uploading",()=>{
  assert.match(src,/track=>track\.stop\(\)/);
  assert.match(src,/document\.addEventListener\("visibilitychange",onVisibility\)/);
  assert.match(src,/recorderRef\.current\.onstop=null/);
  assert.match(src,/URL\.revokeObjectURL/);
  assert.match(src,/generation\.current\+\+/);
  assert.match(src,/no se ha enviado/i);
  assert.doesNotMatch(src,/fetch\(|\/api\/projects|supabase|upload\(/);
});
