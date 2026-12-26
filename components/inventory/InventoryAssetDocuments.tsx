"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useState} from "react";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
type Doc={id:string;asset_name:string;asset_tag:string;kind:string;created_at:string;file_name:string;signature_kind:string;signature_status:string;completed_at:string|null;signer_name:string};
const kinds:Record<string,string>={delivery:"Carta responsiva de entrega",loan:"Carta de préstamo",return:"Acuse de devolución",damage:"Acta de daños",retirement:"Acta de baja"};
const status=(d:Doc)=>d.signature_status==="COMPLETED"?(d.signature_kind==="SIGN"?"Firmado":"Acuse registrado"):d.signature_status==="CANCELLED"?"Solicitud cancelada":d.signature_status==="DECLINED"?"Rechazado por la persona":(d.signature_kind==="SIGN"?"Pendiente de firma":"Pendiente de acuse");
const errors:Record<string,string>={FORBIDDEN:"No tienes permiso para generar documentos de este equipo.",ARCHIVE_FORBIDDEN:"Necesitas acceso de gestión al archivero de la persona (administración o su líder directo).",CANNOT_REQUEST_SELF:"No puedes solicitarte una firma a ti mismo.",INVALID_ASSET_STATE:"El estado del equipo no corresponde a este documento.",SIGNATURE_ALREADY_PENDING:"Ya hay una firma pendiente para este documento.",DAMAGE_NOTE_REQUIRED:"Describe el daño.",EXISTING_DOCUMENT:"Ya existe una responsiva de este movimiento. Consulta Documentos y responsivas.",EVIDENCE_CONFLICT:"El PDF guardado no coincide con el documento reservado. Solicita una revisión.",RATE_LIMITED:"Demasiadas solicitudes. Espera unos minutos."};
function parse(data:unknown):Doc[]{if(!Array.isArray(data))throw Error();return data.filter(d=>d&&typeof d.id==="string"&&typeof d.kind==="string"&&typeof d.signature_status==="string") as Doc[]}
export function InventoryAssetDocuments({rpc,organizationId,assetId,status:assetStatus,canOperate}:{rpc:InventoryRpc;organizationId:string;assetId:string;status:string;canOperate:boolean}){
 const [docs,setDocs]=useState<Doc[]|null>(null);const [error,setError]=useState<string|null>(null);const [reload,setReload]=useState(0);
 const [busy,setBusy]=useState(false);const [notice,setNotice]=useState<{ok:boolean;message:string}|null>(null);const [damage,setDamage]=useState("");const [showDamage,setShowDamage]=useState(false);
 useEffect(()=>{let a=true;Promise.resolve(rpc("inventory_asset_documents_read",{p_org:organizationId,p_asset:assetId,p_mine:false})).then(({data,error})=>{if(error)throw Error();if(a)setDocs(parse(data))}).catch(()=>{if(a)setError("No se pudieron consultar los documentos.")});return()=>{a=false}},[rpc,organizationId,assetId,reload]);
 const options=[assetStatus==="assigned"?"delivery":null,assetStatus==="loaned"?"loan":null,assetStatus==="stored"?"return":null,assetStatus==="retired"?"retirement":null].filter(Boolean) as string[];
 async function generate(kind:string){
  setBusy(true);setNotice(null);
  try{const res=await fetch("/api/v1/inventory/responsiva",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({organizationId,assetId,kind,...(kind==="damage"?{damageNote:damage}:{})})});
   const body=await res.json().catch(()=>({}));
   if(res.ok){setNotice({ok:true,message:body.status==="COMPLETED"?"El documento ya fue confirmado.":body.status==="CANCELLED"?"La solicitud de este documento fue cancelada.":body.status==="DECLINED"?"La persona rechazó este documento.":"Documento guardado en el archivero de la persona y enviado a firma. Aún no está firmado."});setDamage("");setShowDamage(false);setReload(v=>v+1)}
   else setNotice({ok:false,message:errors[body.error]??"No se pudo generar el documento. Reintenta más tarde."});
  }catch{setNotice({ok:false,message:"No se pudo generar el documento. Revisa tu conexión."})}finally{setBusy(false)}
 }
 return <LocalizedClient><div className="space-y-2"><h3 className="font-semibold">Documentos y responsivas</h3>
  {canOperate?<div className="flex flex-wrap gap-2">{options.map(k=><button key={k} type="button" disabled={busy} onClick={()=>generate(k)} className="rounded-xl border border-emerald-600 px-3 py-2 text-sm font-medium disabled:opacity-50">{k==="return"?"Generar acuse de devolución":k==="retirement"?"Generar acta de baja":`Generar ${kinds[k].toLowerCase()}`}</button>)}
   {assetStatus==="assigned"||assetStatus==="loaned"?<button type="button" disabled={busy} aria-pressed={showDamage} onClick={()=>setShowDamage(v=>!v)} className="rounded-xl border px-3 py-2 text-sm">Registrar acta de daños</button>:null}</div>:null}
  {showDamage?<div className="space-y-2 rounded-xl border border-emerald-600/30 p-2"><label className="block text-sm">Descripción del daño<textarea maxLength={1000} value={damage} onChange={e=>setDamage(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"/></label><button type="button" disabled={busy||!damage.trim()} onClick={()=>generate("damage")} className="rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Generando…":"Generar acta de daños"}</button></div>:null}
  {busy?<p role="status" className="text-sm">Generando documento…</p>:null}
  {notice?<p role={notice.ok?"status":"alert"} className="text-sm">{notice.message}</p>:null}
  {error?<p role="alert" className="text-sm">{error} <button type="button" className="underline" onClick={()=>{setError(null);setReload(v=>v+1)}}>Reintentar</button></p>:docs===null?<p role="status" className="text-sm">Consultando documentos…</p>:docs.length===0?<p className="text-sm opacity-80">Sin documentos generados.</p>:
  <ul className="space-y-1 text-sm">{docs.map(d=><li key={d.id} className="flex flex-wrap gap-x-3 border-b border-slate-300/40 py-1 dark:border-slate-700"><span className="font-medium">{kinds[d.kind]??d.kind}</span><span translate="no">{d.signer_name}</span><span className={d.signature_status==="COMPLETED"?"text-emerald-700 dark:text-emerald-300":"opacity-80"}>{status(d)}</span><span className="opacity-70">{new Date(d.created_at).toLocaleDateString("es-MX")}</span></li>)}</ul>}
  <p className="text-xs opacity-70">El PDF se guarda en el archivero privado de la persona. Ella lo firma o acusa en «Mis firmas y acuses»; firma electrónica simple, no e.firma.</p>
 </div></LocalizedClient>;
}
export function MyInventoryDocuments({rpc,organizationId}:{rpc:InventoryRpc;organizationId:string}){
 const [docs,setDocs]=useState<Doc[]|null>(null);const [error,setError]=useState(false);
 useEffect(()=>{let a=true;Promise.resolve(rpc("inventory_asset_documents_read",{p_org:organizationId,p_asset:null,p_mine:true})).then(({data,error})=>{if(error)throw Error();if(a)setDocs(parse(data))}).catch(()=>{if(a)setError(true)});return()=>{a=false}},[rpc,organizationId]);
 const pending=(docs??[]).filter(d=>d.signature_status==="PENDING");
 return <LocalizedClient><section aria-label="Mis responsivas" className="space-y-2"><h2 className="text-lg font-semibold">Mis responsivas</h2>
  {error?<p role="alert" className="text-sm">No se pudieron consultar tus responsivas.</p>:docs===null?<p role="status" className="text-sm">Consultando…</p>:docs.length===0?<p className="text-sm opacity-80">No tienes responsivas de equipo.</p>:<>
   {pending.length?<p className="text-sm">Tienes {pending.length} pendiente{pending.length===1?"":"s"}. <a className="font-semibold underline" href={`/documentos/firmas?empresa=${organizationId}`}>Firmar en Mis firmas y acuses</a></p>:null}
   <ul className="space-y-1 text-sm">{docs.map(d=><li key={d.id} className="flex flex-wrap gap-x-3 border-b border-slate-300/40 py-1 dark:border-slate-700"><span className="font-medium">{kinds[d.kind]??d.kind}</span><span translate="no">{d.asset_name} · {d.asset_tag}</span><span className="opacity-80">{status(d)}</span></li>)}</ul></>}
 </section></LocalizedClient>;
}
