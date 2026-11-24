// Pure asset catalog, accessory history and offboarding checklist rules.
// Server-side authorization and persistence are not implemented here.
function identity(v,label){if(typeof v!=="string"||!v.trim()||v!==v.trim())throw new Error("invalid "+label);return v}

function serial(v){return v==null?null:identity(v,"serial").normalize("NFKC").toUpperCase()}

function assetCatalog(tenant,assets){
 identity(tenant,"tenant");const byId=new Map(),byTag=new Set(),bySerial=new Set();
 for(const a of assets){
  if(a.tenant!==tenant)throw new Error("tenant mismatch");
  const id=identity(a.id,"asset"),tag=identity(a.tag,"tag").normalize("NFKC").toUpperCase(),manufacturer=identity(a.manufacturer,"manufacturer").normalize("NFKC").toUpperCase(),category=identity(a.category,"category"),sn=serial(a.serial);
  if(byId.has(id)||byTag.has(tag))throw new Error("duplicate asset identity");
  const snKey=JSON.stringify([manufacturer,category,sn]);
  if(sn!==null&&bySerial.has(snKey))throw new Error("duplicate serial");
  byId.set(id,{...a,tag,serial:sn});byTag.add(tag);if(sn!==null)bySerial.add(snKey);
 }
 return byId;
}

function activeAccessoryLinks(tenant,assets,events){
 const byId=assetCatalog(tenant,assets),parents=new Map(),seen=new Map();
 for(const e of events){
  if(e.tenant!==tenant)throw new Error("tenant mismatch");
  identity(e.id,"event");identity(e.actor,"actor");identity(e.reason,"reason");
  if(typeof e.at!=="string"||!Number.isFinite(Date.parse(e.at)))throw new Error("invalid event time");
  const sig=JSON.stringify([e.tenant,e.kind,e.parent,e.child,e.actor,e.reason,e.at]);
  if(seen.has(e.id)){if(seen.get(e.id)!==sig)throw new Error("idempotency conflict");continue}seen.set(e.id,sig);
  const parent=identity(e.parent,"parent"),child=identity(e.child,"child");
  if(!byId.has(parent)||!byId.has(child)||parent===child)throw new Error("invalid asset link");
  if(e.kind==="attach"){
   if(parents.has(child))throw new Error("accessory already linked");
   for(let ancestor=parent;ancestor!==undefined;ancestor=parents.get(ancestor))if(ancestor===child)throw new Error("cyclic asset link");
   parents.set(child,parent);
  }else if(e.kind==="detach"){
   if(parents.get(child)!==parent)throw new Error("invalid detach");
   parents.delete(child);
  }else throw new Error("invalid link event");
 }
 return Array.from(parents,([child,parent])=>({parent,child}));
}

function custodyChecklist(tenant,employee,assets,links,states){
 identity(tenant,"tenant");identity(employee,"employee");
 const byId=assetCatalog(tenant,assets),byState=new Map(),children=new Map(),parentOf=new Map();
 for(const st of states){if(st.tenant!==tenant)throw new Error("tenant mismatch");if(!byId.has(st.asset)||byState.has(st.asset))throw new Error("invalid custody state");if(!["stored","assigned","loaned","retired"].includes(st.status))throw new Error("invalid custody status");byState.set(st.asset,st)}
 for(const l of links){if(!byId.has(l.parent)||!byId.has(l.child)||l.parent===l.child||parentOf.has(l.child))throw new Error("invalid link");parentOf.set(l.child,l.parent);const arr=children.get(l.parent)??[];arr.push(l.child);children.set(l.parent,arr)}
 for(const id of parentOf.keys()){const visited=new Set();for(let x=id;x!==undefined;x=parentOf.get(x)){if(visited.has(x))throw new Error("cyclic asset link");visited.add(x)}}
 const result=new Map(),queue=[];
 for(const st of byState.values())if(st.custodian===employee&&["assigned","loaned"].includes(st.status))queue.push(st.asset);
 for(let i=0;i<queue.length;i++){
  const id=queue[i];if(result.has(id))continue;
  const st=byState.get(id),a=byId.get(id);
  const status=!st?"verify_custody":st.custodian===employee&&["assigned","loaned"].includes(st.status)?"return_required":st.status==="stored"?"already_stored":st.status==="retired"?"verify_retired_link":"verify_other_custodian";
  result.set(id,{asset:id,tag:a.tag,serial:a.serial,status,parent:parentOf.get(id)??null});
  for(const child of children.get(id)??[])queue.push(child);
 }
 return Array.from(result.values());
}

export { assetCatalog, activeAccessoryLinks, custodyChecklist };
