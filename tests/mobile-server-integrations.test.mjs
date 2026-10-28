import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
import {generateKeyPairSync,createVerify} from "node:crypto";
import {apnsJwt,apnsPayload,classifyApns,classifyFcm,fcmMessage,googleAssertion,pushText,safeHref,mobilePushEnabled,isPushCategory,validPushToken,parseServiceAccount} from "../lib/mobile-push.ts";
import {evidenceMime,sniffContainer,MAX_MEDIA_BYTES} from "../lib/mobile-evidence.ts";
import {bearer,hashWidgetToken,newWidgetToken,validWidgetToken,widgetSummary} from "../lib/mobile-widget.ts";
import {mergeOfflineProgress,parseSyncRequest,isRevisionConflict} from "../lib/mobile-sync.ts";
import {EMPTY_PRACTICE_PROGRESS} from "../lib/practice-progress.ts";

test("push is off by default and payloads never carry private content",()=>{
 assert.equal(mobilePushEnabled({}),false);
 const m=fcmMessage("t".repeat(40),"assignment","/role-training?organization_id=x");
 assert.equal(m.message.data.title,"Garciloga");assert.equal(m.message.notification,undefined);assert.equal(m.message.android.priority,"NORMAL");
 assert.deepEqual(Object.keys(m.message.data).sort(),["body","category","href","title"]);
 assert.deepEqual({title:m.message.data.title,body:m.message.data.body},pushText("assignment"));
 assert.deepEqual(apnsPayload("review","/role-training").aps.alert,pushText("review"));
 for(const bad of ["https://evil.example","//evil.example","/x\nInjected","javascript:alert(1)"])assert.equal(safeHref(bad),"/notifications");
 assert.equal(isPushCategory("secret"),false);assert.equal(validPushToken("short"),false);
});
test("FCM assertion is RS256 and APNs token is ES256 with raw signature",()=>{
 const rsa=generateKeyPairSync("rsa",{modulusLength:2048});
 const jwt=googleAssertion({client_email:"svc@x.iam.gserviceaccount.com",private_key:rsa.privateKey.export({type:"pkcs8",format:"pem"})},1000);
 const [h,b,s]=jwt.split(".");
 assert.equal(JSON.parse(Buffer.from(b,"base64url")).scope,"https://www.googleapis.com/auth/firebase.messaging");
 assert.ok(createVerify("RSA-SHA256").update(h+"."+b).verify(rsa.publicKey,Buffer.from(s,"base64url")));
 const ec=generateKeyPairSync("ec",{namedCurve:"P-256"});
 const a=apnsJwt(ec.privateKey.export({type:"pkcs8",format:"pem"}),"KEY123","TEAM123",1000).split(".");
 assert.equal(JSON.parse(Buffer.from(a[0],"base64url")).kid,"KEY123");
 assert.equal(Buffer.from(a[2],"base64url").length,64,"raw r||s signature");
 assert.ok(createVerify("SHA256").update(a[0]+"."+a[1]).verify({key:ec.publicKey,dsaEncoding:"ieee-p1363"},Buffer.from(a[2],"base64url")));
 assert.equal(parseServiceAccount("{}"),null);
});
test("provider responses retire dead tokens and retry only transient failures",()=>{
 assert.deepEqual(classifyFcm(200,{}),{ok:true,retryable:false,invalidToken:false,error:null});
 assert.equal(classifyFcm(404,{error:{status:"NOT_FOUND",details:[{errorCode:"UNREGISTERED"}]}}).invalidToken,true);
 assert.equal(classifyFcm(503,{}).retryable,true);assert.equal(classifyFcm(401,{}).retryable,false);
 assert.equal(classifyApns(410,"Unregistered").invalidToken,true);assert.equal(classifyApns(429,"TooManyRequests").retryable,true);
});
test("evidence type comes from the bytes, not the declared name",()=>{
 const jpeg=new Uint8Array([0xff,0xd8,0xff,0xe0,0,0,0,0,0,0,0,0]),webm=new Uint8Array([0x1a,0x45,0xdf,0xa3,0,0,0,0,0,0,0,0]);
 const mp4=new Uint8Array([0,0,0,0x18,0x66,0x74,0x79,0x70,0x69,0x73,0x6f,0x6d]),html=new TextEncoder().encode("<html><script>");
 assert.equal(sniffContainer(jpeg),"jpeg");assert.deepEqual(evidenceMime("photo",jpeg),{mime:"image/webp"});
 assert.deepEqual(evidenceMime("video",webm),{mime:"video/webm"});assert.deepEqual(evidenceMime("audio",mp4),{mime:"audio/mp4"});
 assert.deepEqual(evidenceMime("photo",webm),{error:"UNSUPPORTED_FILE"});assert.deepEqual(evidenceMime("video",html),{error:"UNSUPPORTED_FILE"});
 const big=new Uint8Array(MAX_MEDIA_BYTES+1);big.set(webm);assert.deepEqual(evidenceMime("video",big),{error:"FILE_TOO_LARGE"});
});
test("widget token is random, only its hash is stored and the summary is counts only",()=>{
 const t=newWidgetToken();assert.ok(validWidgetToken(t));assert.notEqual(t,newWidgetToken());
 assert.match(hashWidgetToken(t),/^[0-9a-f]{64}$/);assert.equal(bearer("Bearer "+t),t);assert.equal(bearer("Bearer x"),null);assert.equal(bearer(null),null);
 assert.deepEqual(widgetSummary({pending_assignments:2,due_soon:-1,next_due_at:"nope",unread_notices:3,title:"privado"}),{pendingAssignments:2,dueSoon:0,nextDueAt:null,unreadNotices:3});
});
test("offline sync is strict, idempotent by id and server-first on conflict",()=>{
 const base={...EMPTY_PRACTICE_PROGRESS};
 assert.ok(parseSyncRequest({mutationId:"m".repeat(20),kind:"practice_progress",baseRevision:3,progress:base}));
 for(const bad of [{kind:"exam"},{baseRevision:-1},{mutationId:"x"},{extra:1}])assert.equal(parseSyncRequest({mutationId:"m".repeat(20),kind:"practice_progress",baseRevision:3,progress:base,...bad}),null);
 const server={...base,passed:["a"],onboarding:[2],pulse:"servidor"},offline={...base,passed:["b","a"],onboarding:[0,2],pulse:"offline"};
 const merged=mergeOfflineProgress(server,offline);
 assert.deepEqual(merged.passed,["a","b"]);assert.deepEqual(merged.onboarding,[0,2]);assert.equal(merged.pulse,"servidor");
 assert.deepEqual(mergeOfflineProgress(server,{...offline,role:"other"}),server);
 assert.equal(isRevisionConflict({code:"40001"}),true);assert.equal(isRevisionConflict({code:"42501"}),false);
});
test("routes are behind their own flags and writes use the session identity",()=>{
 for(const [f,flag] of [["app/api/mobile/push/route.ts","mobilePushEnabled"],["app/api/mobile/widget/route.ts","mobileWidgetEnabled"],["app/api/mobile/evidence/route.ts","mobileEvidenceEnabled"],["app/api/mobile/sync/route.ts","mobileSyncEnabled"]]){
  const s=fs.readFileSync(f,"utf8");assert.match(s,new RegExp(flag+"\\(\\)"),f);
 }
 assert.match(fs.readFileSync("lib/mobile-api.ts","utf8"),/trustedWorkspaceMutation/);
 assert.match(fs.readFileSync("app/api/mobile/sync/route.ts","utf8"),/r\.session\.supabase\.rpc\('save_private_practice_progress'/);
});
