import "server-only";
import type {createAdminSupabase} from "../admin";
import {haversineMeters} from "./capture";

type Admin = ReturnType<typeof createAdminSupabase>;
export type PresenceResult = {
 enabled:boolean; result:"VERIFIED"|"PROVISIONAL"|"BLOCKED"|"NOT_REQUIRED";
 reason:string; branchId:string|null; radiusMeters:number;
 distanceMeters:number|null; accuracyMeters:number|null; challengeToken:string|null;
 alertsEnabled:boolean;
};
type Position = {lat:number;lng:number;accuracyMeters?:number}|null;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notRequired:PresenceResult={enabled:false,result:"NOT_REQUIRED",reason:"NOT_ENABLED",branchId:null,radiusMeters:50,distanceMeters:null,accuracyMeters:null,challengeToken:null,alertsEnabled:true};

export const blockedPresence=(reason:string,branchId:string|null):PresenceResult=>
 ({...notRequired,enabled:true,result:"BLOCKED",reason,branchId});
/** A failed check on an exit becomes evidence pending review; it never becomes VERIFIED. */
export const exitForReview=(proof:PresenceResult):PresenceResult=>proof.result!=="BLOCKED"?proof
 :{...proof,result:"PROVISIONAL",reason:("EXIT_"+proof.reason).slice(0,80),challengeToken:null};

/** Validate the office, GPS and a server-issued temporary QR independently of the client. */
export async function checkPresence(admin:Admin,args:{
 organizationId:string;employeeId:string;branchId:string|null;token:unknown;
 geo:Position;isOfflineSync:boolean;isMockLocation?:boolean;recordedAtUtc:string;serverNowUtc:string;
}):Promise<PresenceResult>{
 if(!args.branchId)return notRequired;
 const {data:cfg,error}=await admin.from("tt_presence_settings")
  .select("enabled,radius_meters,gps_accuracy_limit_meters,alerts_enabled,mode,offline_policy")
  .eq("organization_id",args.organizationId).eq("branch_id",args.branchId).maybeSingle();
 if(error)throw new Error("PRESENCE_POLICY_UNAVAILABLE");
 if(!cfg?.enabled)return notRequired;
 const base:PresenceResult={enabled:true,result:"BLOCKED",reason:"PRESENCE_UNVERIFIED",
  branchId:args.branchId,radiusMeters:cfg.radius_meters,distanceMeters:null,
  accuracyMeters:args.geo?.accuracyMeters??null,challengeToken:null,alertsEnabled:cfg.alerts_enabled};
 if(cfg.mode!=="GPS_QR"||cfg.offline_policy!=="PROVISIONAL_REVIEW")throw new Error("PRESENCE_POLICY_INVALID");
 // Browser-provided offline flags are not proof. A provisional mark ALWAYS requires manager review.
 // An offline flag never grants VERIFIED status, even when the device reconnects immediately.
 if(args.isOfflineSync)
  return {...base,result:"PROVISIONAL",reason:"OFFLINE_PROVISIONAL_REVIEW"};
 if(!args.geo||!Number.isFinite(args.geo.lat)||!Number.isFinite(args.geo.lng))
  return {...base,reason:"PRESENCE_GPS_REQUIRED"};
 if(!Number.isFinite(args.geo.accuracyMeters)||Number(args.geo.accuracyMeters)>Math.min(cfg.gps_accuracy_limit_meters,cfg.radius_meters))
  return {...base,reason:"PRESENCE_GPS_INACCURATE"};
 const {data:fence,error:fenceError}=await admin.from("tt_geofences")
  .select("center_lat,center_lng").eq("organization_id",args.organizationId)
  .eq("branch_id",args.branchId).eq("active",true).eq("kind","CIRCLE").order("id").limit(1).maybeSingle();
 if(fenceError)throw new Error("PRESENCE_GEOFENCE_UNAVAILABLE");
 if(!fence)return {...base,reason:"PRESENCE_OFFICE_LOCATION_MISSING"};
 const distance=Math.round(haversineMeters({lat:args.geo.lat,lng:args.geo.lng},
  {lat:fence.center_lat,lng:fence.center_lng}));
 if(distance>cfg.radius_meters)return {...base,distanceMeters:distance,reason:"PRESENCE_OUTSIDE_RADIUS"};
 if(typeof args.token!=="string"||!UUID.test(args.token))
  return {...base,distanceMeters:distance,reason:"PRESENCE_QR_REQUIRED"};
 const {data:challenge,error:challengeError}=await admin.from("tt_presence_shield_challenges")
  .select("token,expires_at").eq("organization_id",args.organizationId)
  .eq("branch_id",args.branchId).eq("token",args.token).maybeSingle();
 if(challengeError)throw new Error("PRESENCE_CHALLENGE_UNAVAILABLE");
 if(!challenge||Date.parse(challenge.expires_at)<=Date.parse(args.serverNowUtc))
  return {...base,distanceMeters:distance,reason:"PRESENCE_QR_EXPIRED"};
 const {data:previous,error:previousError}=await admin.from("tt_presence_shield_evidence")
  .select("id").eq("organization_id",args.organizationId)
  .eq("employee_id",args.employeeId).eq("challenge_token",challenge.token)
  .eq("result","VERIFIED").limit(1);
 if(previousError)throw new Error("PRESENCE_REPLAY_CHECK_FAILED");
 if(previous?.length)return {...base,distanceMeters:distance,reason:"PRESENCE_QR_REPLAYED"};
 if(args.isMockLocation)
  return {...base,result:"PROVISIONAL",reason:"MOCK_LOCATION_PROVISIONAL_REVIEW",distanceMeters:distance};
 return {...base,result:"VERIFIED",reason:"GPS_QR_VERIFIED",
  distanceMeters:distance,challengeToken:challenge.token};
}

/** Evidence is stored independently of the attendance hours, never as a fake worked-time entry. */
export async function recordPresence(admin:Admin,args:{
 organizationId:string;employeeId:string;clientPunchId:string;recordedAtUtc:string;proof:PresenceResult;
}):Promise<PresenceResult>{
 const p=args.proof;
 if(!p.enabled||!p.branchId)return p;
 const {error}=await admin.from("tt_presence_shield_evidence").insert({
  organization_id:args.organizationId,branch_id:p.branchId,employee_id:args.employeeId,
  client_punch_id:args.clientPunchId,challenge_token:p.challengeToken,
  result:p.result,reason:p.reason,radius_meters:p.radiusMeters,
  distance_meters:p.distanceMeters,accuracy_meters:p.accuracyMeters,
  recorded_at_utc:args.recordedAtUtc,
  review_status:p.result==="PROVISIONAL"?"PENDING":"NONE"
 });
 if(error){
  if(error.code!=="23505")throw new Error("PRESENCE_EVIDENCE_UNAVAILABLE");
  // A conflict on a different client punch id means a QR reuse race.
  if(p.challengeToken){
   const {data:replayed}=await admin.from("tt_presence_shield_evidence")
    .select("client_punch_id").eq("organization_id",args.organizationId)
    .eq("employee_id",args.employeeId).eq("challenge_token",p.challengeToken)
    .eq("result","VERIFIED").limit(1);
   if(replayed?.some(x=>x.client_punch_id!==args.clientPunchId))
     throw new Error("PRESENCE_QR_REPLAYED");
  }
  const {data:existing,error:readError}=await admin.from("tt_presence_shield_evidence")
   .select("result,reason").eq("organization_id",args.organizationId)
   .eq("employee_id",args.employeeId).eq("client_punch_id",args.clientPunchId).maybeSingle();
  if(readError||!existing||existing.result!==p.result||existing.reason!==p.reason)
   throw new Error("PRESENCE_EVIDENCE_CONFLICT");
 }
 if(p.alertsEnabled&&p.result!=="VERIFIED"){
  const {data:employee}=await admin.from("tt_employees")
   .select("user_id").eq("organization_id",args.organizationId).eq("id",args.employeeId).maybeSingle();
  const {data:members}=await admin.from("organization_memberships")
   .select("user_id,role,reports_to").eq("organization_id",args.organizationId).eq("active",true);
  const worker=members?.find(m=>m.user_id===employee?.user_id);
  const recipients=(members??[]).filter(m=>m.user_id!==employee?.user_id &&
   (["owner","admin"].includes(m.role)||m.user_id===worker?.reports_to));
  for(const m of recipients){
   await admin.from("business_ops_notifications").insert({
    organization_id:args.organizationId,recipient_id:m.user_id,
    kind:p.result==="PROVISIONAL"?"time_tracking.presence.provisional":"time_tracking.presence.blocked",
    resource_type:"tt_employee",resource_id:args.employeeId,
    title:p.result==="PROVISIONAL"?"Fichaje provisional: comprobar presencia":"Intento de fichaje sin verificación de presencia"
   }).then(()=>{},()=>{});
  }
 }
 return p;
}
