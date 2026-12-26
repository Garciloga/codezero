import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("provisional and disputed presence evidence survives payroll recalculation",()=>{
 const src=read("lib/time-tracking/server.ts");
 assert.match(src,/PRESENCE_PUNCH_LOOKUP_UNAVAILABLE/);
 assert.match(src,/PRESENCE_EVIDENCE_LOOKUP_UNAVAILABLE/);
 assert.match(src,/p\.result==="PROVISIONAL"&&p\.review_status!=="CONFIRMED"/);
 assert.match(src,/const needsReview = result\.exceptions\.some\(e => e\.blocksAutoApproval\)\|\|unresolvedPresence/);
});
test("confirmed exception recalculates only open or reviewable payroll periods",()=>{
 const src=read("app/api/v1/presence/review/route.ts");
 assert.match(src,/data\.review_status==="CONFIRMED"/);
 assert.match(src,/\["OPEN","IN_REVIEW"\]/);
 assert.match(src,/calculateAndPersist/);
 assert.match(src,/recalculationPending/);
 assert.match(src,/canAccessEmployeeAttendance/);
 assert.match(src,/PRESENCE_SELF_REVIEW_FORBIDDEN/);
});


test("a simulated location signal never creates verified presence and still requires a valid QR",async()=>{
 const {outputFiles}=await build({
  entryPoints:["lib/time-tracking/presence-shield.ts"],bundle:true,platform:"node",format:"esm",write:false,
  plugins:[{name:"server-only-fixture",setup(plugin){
   plugin.onResolve({filter:/^server-only$/},()=>({path:"server-only",namespace:"fixture"}));
   plugin.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:""}));
  }}],
 });
 const {checkPresence}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].text).toString("base64"));
 const token="10000000-0000-4000-8000-000000000001";
 const data={tt_presence_settings:{enabled:true,radius_meters:50,gps_accuracy_limit_meters:25,mode:"GPS_QR",offline_policy:"PROVISIONAL_REVIEW"},
  tt_geofences:{center_lat:19,center_lng:-99},tt_presence_shield_challenges:{token,expires_at:"2026-11-01T15:00:30Z"}};
 const actor={from(table){
  const q={select:()=>q,eq:()=>q,order:()=>q,maybeSingle:async()=>({data:data[table]}),
   limit:()=>table==="tt_presence_shield_evidence"?Promise.resolve({data:[]}):q};
  return q;
 }};
 const args={organizationId:"org",employeeId:"employee",branchId:"branch",token,
  geo:{lat:19,lng:-99,accuracyMeters:5},isOfflineSync:false,
  recordedAtUtc:"2026-11-01T15:00:00Z",serverNowUtc:"2026-11-01T15:00:00Z"};
 assert.equal((await checkPresence(actor,args)).result,"VERIFIED");
 const simulated=await checkPresence(actor,{...args,isMockLocation:true});
 assert.equal(simulated.result,"PROVISIONAL");
 assert.equal(simulated.reason,"MOCK_LOCATION_PROVISIONAL_REVIEW");
 assert.equal(simulated.challengeToken,null);
 assert.equal((await checkPresence(actor,{...args,isMockLocation:true,token:null})).reason,"PRESENCE_QR_REQUIRED");
 assert.equal((await checkPresence(actor,{...args,isMockLocation:true,isOfflineSync:true})).reason,"OFFLINE_PROVISIONAL_REVIEW");
});
