/** V25 offline contextual hypotheses; scope is caller-bound, not authorization. No free text or automatic persistence. */
export const CONTEXT_KEYS=["licenseAvailable","bulkOffboarding","openShift","entryWithoutValidatedPresence","connectionFailed","pocketAssigned","employeeRole","overtimeApproved","signatureDocumentCompleted","cancelAbsence","absenceStarted","overtimeApprovalConfigChanged","requireCenterPresence","centerPresenceShieldActive"];
export function createContextMemory({scope,ttlMs=1800000,keys}){
 const fail=()=>{throw Error("V25_INVALID_CONTEXT")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{8,80}$/.test(x);
 const time=x=>Number.isSafeInteger(x)&&x>=0&&x<=Number.MAX_SAFE_INTEGER-86400000;
 if(!validId(scope)||!Number.isSafeInteger(ttlMs)||ttlMs<1000||ttlMs>86400000||!Array.isArray(keys)||!keys.length||keys.length>30||new Set(keys).size!==keys.length||keys.some(k=>typeof k!=="string"||!/^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(k)||["constructor","prototype","__proto__"].includes(k)))fail();
 const allowed=new Set(keys),clone=x=>JSON.parse(JSON.stringify(x));
 function validate(s,now){
  if(!time(now)||!exact(s,["id","schema","scope","revision","updatedAt","entries"])||s.id!=="nara-context-v25"||s.schema!==1||s.scope!==scope||!Number.isSafeInteger(s.revision)||s.revision<0||s.revision>=Number.MAX_SAFE_INTEGER||!time(s.updatedAt)||s.updatedAt>now||!Array.isArray(s.entries)||s.entries.length>allowed.size)fail();
  const seen=new Set();
  for(const e of s.entries){if(!exact(e,["key","value","origin","observedAt","expiresAt"])||!allowed.has(e.key)||seen.has(e.key)||typeof e.value!=="boolean"||e.origin!=="user_declared_hypothesis"||!time(e.observedAt)||e.observedAt>s.updatedAt||e.expiresAt!==e.observedAt+ttlMs)fail();seen.add(e.key);}
 }
 const empty=now=>{if(!time(now))fail();return {id:"nara-context-v25",schema:1,scope,revision:0,updatedAt:now,entries:[]};};
 const snapshot=(s,now)=>{validate(s,now);return {...clone(s),entries:s.entries.filter(e=>e.expiresAt>now).map(clone)};};
 function update(s,now,expectedRevision,patch){
  validate(s,now);if(expectedRevision!==s.revision||!plain(patch)||Object.entries(patch).some(([k,v])=>!allowed.has(k)||(typeof v!=="boolean"&&v!==null)))fail();
  const entries=new Map(snapshot(s,now).entries.map(e=>[e.key,e]));
  for(const [key,value] of Object.entries(patch)){if(value===null)entries.delete(key);else entries.set(key,{key,value,origin:"user_declared_hypothesis",observedAt:now,expiresAt:now+ttlMs});}
  return {...s,revision:s.revision+1,updatedAt:now,entries:[...entries.values()].sort((a,b)=>a.key.localeCompare(b.key))};
 }
 function decision(s,now,request,kernel){
  validate(s,now);if(!exact(request,["goals","assumptions","protectedKeys"])||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!allowed.has(k)||typeof v!=="boolean")||!Array.isArray(request.goals)||!Array.isArray(request.protectedKeys)||typeof kernel!=="function")fail();
  const saved=snapshot(s,now).entries,remembered=Object.fromEntries(saved.map(e=>[e.key,e.value])),conflicts=Object.keys(request.assumptions).filter(k=>Object.hasOwn(remembered,k)&&remembered[k]!==request.assumptions[k]);
  const assumptions={...remembered,...request.assumptions};
  if(request.protectedKeys.some(k=>!Object.hasOwn(assumptions,k)))fail();
  const base={id:"nara-context-decision-v25",scope:"offline_hypotheses_only",revision:s.revision,productionApproved:false,actions:[],requiresLiveSourceCheck:true,requiresIndependentReview:true,memoryUpdated:false};
  if(conflicts.length)return {...base,status:"context_conflict_requires_explicit_update",conflicts,result:null};
  const result=kernel({kind:"decision",goals:request.goals,assumptions,protectedKeys:request.protectedKeys});
  if(result?.id!=="nara-cognitive-kernel-v24"||result.kind!=="decision"||result.productionApproved!==false||result.requiresLiveSourceCheck!==true||result.requiresIndependentReview!==true||!Array.isArray(result.actions)||result.actions.length||result.automaticLearning!==false)fail();
  return {...base,status:"conditional_context_preview",origins:Object.keys(assumptions).sort().map(key=>({key,origin:Object.hasOwn(request.assumptions,key)?"current_user_hypothesis":"remembered_user_hypothesis"})),result};
 }
 const serialize=(s,now)=>JSON.stringify(snapshot(s,now));
 const restore=(raw,now)=>{if(typeof raw!=="string"||raw.length>20000)fail();return snapshot(JSON.parse(raw),now);};
 return {empty,update,snapshot,decision,serialize,restore};
}
