"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {buildCustodyCommand,type CustodyAsset,type CustodyMode} from "../../lib/inventory/custody-fields.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
type Props={rpc:InventoryRpc;organizationId:string;locationId:string;assetId:string;onBusy:(busy:boolean)=>void;onSaved:()=>void;onClose:()=>void};
type Choice={id:string;label:string};
const isId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const modes:Record<CustodyMode,string>={assign:"Asignar",loan:"Prestar",return:"Devolver"};
const groupStatuses:Record<string,string>={stored:"En almacén",assigned:"Asignado",loaned:"En préstamo",retired:"Dado de baja"};
const conditions=[["new","Nuevo"],["good","Bueno"],["fair","Regular"],["damaged","Dañado"],["lost","Extraviado"],["maintenance","Requiere mantenimiento"]];
const fieldClass="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
function parseAsset(data:unknown,id:string):CustodyAsset{
 if(!data||typeof data!=="object")throw Error("Respuesta inválida");
 const d=data as Record<string,unknown>;
 if(d.id!==id||typeof d.name!=="string"||typeof d.tag!=="string"||typeof d.status!=="string"||!["stored","assigned","loaned","retired"].includes(d.status)||typeof d.condition!=="string"||typeof d.version!=="number"||!Number.isSafeInteger(d.version)||d.version<1||typeof d.can_assign!=="boolean"||typeof d.can_return!=="boolean"||(d.custodian_id!==null&&!isId(d.custodian_id))||(d.custodian_name!==null&&typeof d.custodian_name!=="string"))throw Error("Respuesta inválida");
 return d as CustodyAsset;
}
type GroupMember={id:string;version:number;tag:string;name:string;serial:string|null;condition:string;status:string;parent_id:string|null;custodian_id:string|null};
function parseGroup(data:unknown,assetId:string):GroupMember[]{
 if(!Array.isArray(data)||data.length<1||data.length>100)throw Error("Grupo inválido");
 const ids=new Set<string>();
 for(const value of data){
  if(!value||!isId(value.id)||ids.has(value.id)||!Number.isSafeInteger(value.version)||value.version<1
   ||typeof value.tag!=="string"||typeof value.name!=="string"
   ||(value.serial!==null&&typeof value.serial!=="string")||typeof value.condition!=="string"
   ||!["stored","assigned","loaned","retired"].includes(value.status)
   ||(value.custodian_id!==null&&!isId(value.custodian_id))
   ||(value.id===assetId?value.parent_id!==null:!isId(value.parent_id)))throw Error("Grupo inválido");
  ids.add(value.id);
 }
 if(!ids.has(assetId)||data.some(item=>item.parent_id!==null&&!ids.has(item.parent_id)))throw Error("Grupo inválido");
 return data;
}
export function InventoryCustodyPanel({rpc,organizationId,locationId,assetId,onBusy,onSaved,onClose}:Props){
 const [asset,setAsset]=useState<CustodyAsset|null>(null);const [mode,setMode]=useState<CustodyMode|null>(null);
 const [fields,setFields]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const [error,setError]=useState<string|null>(null);
 const [includeAccessories,setIncludeAccessories]=useState(true);
 const [group,setGroup]=useState<GroupMember[]|null>(null);
 const [groupError,setGroupError]=useState(false);
 const [groupReviewed,setGroupReviewed]=useState(false);
 const needsReview=includeAccessories&&(group?.length??0)>1;
 const [loading,setLoading]=useState(true);const [retry,setRetry]=useState(0);
 const [draft,setDraft]=useState("");const [search,setSearch]=useState("");const [members,setMembers]=useState<Choice[]>([]);const [memberLoading,setMemberLoading]=useState(false);const [memberError,setMemberError]=useState(false);const [memberRetry,setMemberRetry]=useState(0);const [limited,setLimited]=useState(false);
 const lock=useRef(false);const request=useRef<{fingerprint:string;id:string}|null>(null);
 useEffect(()=>{let active=true;setLoading(true);setAsset(null);setError(null);
 Promise.resolve(rpc("inventory_custody_options",{p_org:organizationId,p_location:locationId,p_kind:"asset",p_asset:assetId})).then(({data,error})=>{if(error)throw Error("Acceso denegado");return parseAsset(data,assetId)}).then(a=>{if(active){setAsset(a);setMode(a.can_assign?"assign":a.can_return?"return":null)}}).catch(()=>{if(active)setError("No se pudo consultar la custodia del activo.")}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[rpc,organizationId,locationId,assetId,retry]);
 useEffect(()=>{
  let active=true;
  setGroup(null);setGroupError(false);setGroupReviewed(false);
  if(!includeAccessories)return;
  Promise.resolve(rpc("inventory_group_snapshot",{p_org:organizationId,p_location:locationId,p_asset:assetId}))
   .then(({data,error})=>{if(error)throw Error("Grupo no disponible");return parseGroup(data,assetId)})
   .then(snapshot=>{if(active)setGroup(snapshot)})
   .catch(()=>{if(active)setGroupError(true)});
  return()=>{active=false};
 },[rpc,organizationId,locationId,assetId,includeAccessories,retry]);
 useEffect(()=>{let active=true;setMembers([]);setMemberError(false);setMemberLoading(false);setLimited(false);if(mode!=="assign"&&mode!=="loan")return;
 setMemberLoading(true);
 Promise.resolve(rpc("inventory_custody_options",{p_org:organizationId,p_location:locationId,p_kind:"members",p_after:null,p_limit:100,p_search:search})).then(({data,error})=>{if(error||!Array.isArray(data)||data.length>100||data.some(x=>!x||!isId(x.id)||typeof x.label!=="string"))throw Error("Directorio inválido");if(active){setMembers(data as Choice[]);setLimited(data.length===100)}}).catch(()=>{if(active)setMemberError(true)}).finally(()=>{if(active)setMemberLoading(false)});return()=>{active=false}},[rpc,organizationId,locationId,mode,search,memberRetry]);
 const change=(key:string,value:string)=>setFields(v=>({...v,[key]:value}));
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!asset||!mode||lock.current||(includeAccessories&&!group)||(needsReview&&!groupReviewed))return;
 setError(null);let command:ReturnType<typeof buildCustodyCommand>;
 try{if(mode!=="return"&&!members.some(m=>m.id===fields.member))throw Error("Selecciona un colaborador de la lista actual.");command=buildCustodyCommand(asset,locationId,mode,fields)}catch(e){setError(e instanceof Error?e.message:"Revisa la información.");return}
 lock.current=true;setBusy(true);onBusy(true);
 try{const payload=includeAccessories?{...command.fields,reviewed_members:group}:command.fields;
 const fingerprint=JSON.stringify([command.kind,payload]);if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
 const {data,error}=await rpc(includeAccessories?"inventory_group_custody":"inventory_submit",{p_org:organizationId,p_request:request.current.id,p_kind:command.kind,p_fields:payload});
 if(error){
  if(error.code==="23514"||error.code==="40001"){
   setGroupReviewed(false);setGroup(null);setGroupError(includeAccessories);
   setError("La custodia cambió o la operación no está permitida. Actualiza la custodia antes de reintentar.");
  }else setError(error.code==="42501"?"No tienes permiso para esta acción.":"No se pudo confirmar el movimiento. Reintenta con los mismos datos.");
  return;
 }
 const result=data as {ok?:unknown;event_id?:unknown}|null;if(result?.ok!==true||!isId(result.event_id)){setError("El servidor no confirmó el movimiento.");return}
 request.current=null;onSaved();
 }catch{setError("No se pudo confirmar el movimiento. Reintenta con los mismos datos.")}finally{lock.current=false;setBusy(false);onBusy(false)}
 }
 return <LocalizedClient><section className="min-w-0 space-y-4 rounded-2xl border border-slate-300 p-4 dark:border-slate-700" aria-label="Gestionar custodia">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Gestionar custodia</h2><button type="button" disabled={busy} onClick={onClose} className="rounded-xl border px-3 py-2 text-sm">Cerrar</button></div>
 {loading?<p role="status">Consultando equipo…</p>:null}
 {asset?<><p translate="no" className="break-words font-medium">{asset.name} · {asset.tag}</p><p className="text-sm">Responsable actual: {asset.custodian_name??"Sin asignación"}</p><p className="text-sm opacity-80">Verifica los accesorios físicamente antes de confirmar.</p>
 <div className="flex flex-wrap gap-2">{(asset.can_assign?["assign","loan"]:asset.can_return?["return"]:[]).map(m=><button key={m} type="button" disabled={busy} aria-pressed={mode===m} onClick={()=>{setMode(m as CustodyMode);setFields({});setError(null)}} className="rounded-xl border px-3 py-2 text-sm aria-pressed:border-emerald-600">{modes[m as CustodyMode]}</button>)}</div>
 {!mode?<p>El estado del equipo no permite asignarlo, prestarlo o devolverlo.</p>:<form onSubmit={submit} className="space-y-3"><fieldset disabled={busy} className="space-y-3">
 {mode!=="return"?<><div className="flex flex-wrap gap-2"><input aria-label="Buscar colaborador" maxLength={100} value={draft} onChange={e=>setDraft(e.target.value)} className={fieldClass} placeholder="Buscar colaborador"/><button type="button" onClick={()=>{setSearch(draft.trim());setMemberRetry(v=>v+1);change("member","")}} className="rounded-xl border px-3 py-2 text-sm">Buscar</button></div>
 <label className="block text-sm">Colaborador<select required disabled={memberLoading||memberError} className={fieldClass} value={fields.member??""} onChange={e=>change("member",e.target.value)}><option value="">Seleccionar</option>{members.map(m=><option translate="no" key={m.id} value={m.id}>{m.label}</option>)}</select></label>
 {memberLoading?<p role="status">Buscando…</p>:memberError?<p role="alert">No se pudo cargar el directorio. Vuelve a buscar.</p>:limited?<p className="text-xs">Refina la búsqueda para encontrar más colaboradores.</p>:null}</>:null}
 {mode==="loan"?<label className="block text-sm">Fecha límite de devolución (hora local del dispositivo)<input required type="datetime-local" className={fieldClass} value={fields.due_at??""} onChange={e=>change("due_at",e.target.value)}/></label>:null}
 {mode==="return"?<label className="block text-sm">Condición de devolución<select required className={fieldClass} value={fields.condition??""} onChange={e=>change("condition",e.target.value)}><option value="">Seleccionar</option>{conditions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>:null}
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeAccessories} onChange={e=>setIncludeAccessories(e.target.checked)}/>Incluir accesorios vinculados</label>
 {includeAccessories&&groupError?<p role="alert">No se pudo consultar el grupo. Actualiza la custodia o gestiona el equipo por separado.</p>:null}
 {includeAccessories&&!group&&!groupError?<p role="status">Consultando accesorios…</p>:null}
 {includeAccessories&&group?<ul aria-label="Accesorios revisados" className="space-y-2 text-sm">
  {group.filter(item=>item.id!==assetId).map(item=><li key={item.id} className="break-words"><span translate="no">{item.name}</span> · <span translate="no">{item.tag}</span>{item.serial?` · ${item.serial}`:""} · {groupStatuses[item.status]} · {conditions.find(([value])=>value===item.condition)?.[1]??item.condition}</li>)}
  {group.length===1?<li>Sin accesorios vinculados.</li>:null}
 </ul>:null}
 {needsReview?<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={groupReviewed} onChange={e=>setGroupReviewed(e.target.checked)}/>Confirmo que revisé los accesorios</label>:null}
 {includeAccessories?<p className="text-xs opacity-80">El equipo y sus accesorios se guardan juntos. Si un accesorio no puede completar la operación, no se registra ningún cambio.{mode==="return"?" Cada accesorio conserva su condición registrada.":null}</p>:null}
 <label className="block text-sm">Motivo<textarea required maxLength={500} className={fieldClass} value={fields.reason??""} onChange={e=>change("reason",e.target.value)}/></label>
 </fieldset><button type="submit" disabled={busy||(includeAccessories&&!group)||(needsReview&&!groupReviewed)||(mode!=="return"&&(memberLoading||memberError))} className="rounded-xl bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy?"Confirmando…":modes[mode]}</button></form>}</>:null}
 {error?<p role="alert" className="text-sm">{error}</p>:null}
 {!loading?<button type="button" disabled={busy} onClick={()=>{setFields({});setRetry(v=>v+1)}} className="text-sm underline">Actualizar custodia</button>:null}
 </section></LocalizedClient>;
}
