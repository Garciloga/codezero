/** V35 offline identity/context continuity; trusted checkpoint storage required, not authentication. */
export function createContinuity(identity,environment,memory){
 const fail=()=>{throw Error("V35_INVALID_CONTINUITY")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype,exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const safe=r=>r?.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&Array.isArray(r.actions)&&r.actions.length===0;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),clone=x=>JSON.parse(JSON.stringify(x)),time=x=>Number.isSafeInteger(x)&&x>=0;
 if(typeof identity!=="function"||typeof environment!=="function"||typeof memory?.snapshot!=="function")fail();
 const i=identity("overview"),e=environment({kind:"overview"}),p=i?.result,g=e?.result;
 if(!safe(i)||!safe(e)||i.id!=="nara-functional-identity-v33"||i.status!=="configured_historical_profile"||e.id!=="nara-environment-v34"||e.status!=="historical_catalog"||e.tenantStateKnown!==false||e.operationalState!=="unknown_not_observed"||p?.identity?.name!=="Nara"||p.identity.organization!=="Garciloga"||p.identity.version!==33||p.identity.purpose!=="assist_with_public_documented_garciloga_knowledge"||p.limits?.subjectiveConsciousness!=="not_demonstrated"||p.limits.consciousnessPercent!==null||p.limits.permissionAuthority!==false||p.limits.operationalActions!==false||p.limits.privateDataAccess!==false||!Array.isArray(p.provenance)||!plain(g?.provenance)||g.identitySeparateFromEnvironment!==true||g.groupsAreEditorialNotProductInventory!==true)fail();
 const lineage={name:"Nara",organization:"Garciloga",purpose:p.identity.purpose,identityVersion:33,environmentVersion:34,continuityVersion:35,identityEvidence:clone(p.provenance),environmentEvidence:clone(g.provenance)};
 const header={id:"nara-continuity-v35",schema:1,lineage};
 function checkpoint(context,now){
  if(!time(now))fail();
  const s=memory.snapshot(context,now);
  if(s?.id!=="nara-context-v25"||!time(s.updatedAt)||s.updatedAt>now||!Number.isSafeInteger(s.revision)||!Array.isArray(s.entries))fail();
  return {...clone(header),savedAt:now,context:clone(s)};
 }
 function validate(cp,now,minRevision){
  if(!time(now)||!Number.isSafeInteger(minRevision)||minRevision<0||!exact(cp,["id","schema","lineage","savedAt","context"])||cp.id!==header.id||cp.schema!==1||!same(cp.lineage,lineage)||!time(cp.savedAt)||cp.savedAt>now)fail();
  const s=memory.snapshot(cp.context,cp.savedAt);
  if(!same(s,cp.context)||s.revision<minRevision)fail();
  return memory.snapshot(s,now);
 }
 const serialize=(context,now)=>JSON.stringify(checkpoint(context,now));
 const restore=(raw,now,minRevision)=>{if(typeof raw!=="string"||raw.length>24000)fail();return validate(JSON.parse(raw),now,minRevision);};
 const inspect=(raw,now,minRevision)=>{
  const context=restore(raw,now,minRevision);
  return {id:"nara-continuity-view-v35",schema:1,identity:clone(p.identity),environment:{guideCount:g.guideCount,faqTotal:g.faqTotal,matched:g.matched,groupCount:g.groupCount,operationalState:"unknown_not_observed"},context:{revision:context.revision,activeHypotheses:context.entries.length,origin:"user_declared_hypothesis"},lineage:clone(lineage),productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true,subjectiveConsciousness:"not_demonstrated",persistentStorageDeployed:false};
 };
 function compare(previousRaw,currentRaw,now,minRevision){
  if(typeof previousRaw!=="string"||typeof currentRaw!=="string"||previousRaw.length>24000||currentRaw.length>24000)fail();
  const previous=JSON.parse(previousRaw),current=JSON.parse(currentRaw);
  validate(previous,now,0);const curr=validate(current,now,minRevision);
  if(current.savedAt<previous.savedAt||curr.revision<previous.context.revision||curr.updatedAt<previous.context.updatedAt||curr.scope!==previous.context.scope)fail();
  const prev=memory.snapshot(previous.context,current.savedAt),atCurrent=memory.snapshot(current.context,current.savedAt);
  if(curr.revision===previous.context.revision&&!same(prev,atCurrent))fail();
  const old=new Map(prev.entries.map(x=>[x.key,x])),next=new Map(atCurrent.entries.map(x=>[x.key,x]));
  const added=[...next.keys()].filter(k=>!old.has(k)).sort(),removed=[...old.keys()].filter(k=>!next.has(k)).sort(),corrected=[...next.keys()].filter(k=>old.has(k)&&old.get(k).value!==next.get(k).value).sort(),refreshed=[...next.keys()].filter(k=>old.has(k)&&old.get(k).value===next.get(k).value&&old.get(k).observedAt!==next.get(k).observedAt).sort();
  return {id:"nara-continuity-comparison-v35",schema:1,status:"same_configured_lineage",previousRevision:prev.revision,currentRevision:curr.revision,added,removed,corrected,refreshed,expiredBeforeCurrent:previous.context.entries.filter(x=>x.expiresAt<=current.savedAt).map(x=>x.key).sort(),expiredAfterCurrent:atCurrent.entries.filter(x=>x.expiresAt<=now).map(x=>x.key).sort(),identityChanged:false,environmentEvidenceChanged:false,verifiedFactsAdded:0,productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true,subjectiveConsciousness:"not_demonstrated"};
 }
 return {checkpoint,serialize,restore,inspect,compare};
}
