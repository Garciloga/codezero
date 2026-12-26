"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useRef,useState,type FormEvent,type ReactNode} from "react";
import {specs,validateCommand,type InventoryCommandKind,type InventoryFieldType,type InventoryCommand} from "../../lib/inventory/commands.mjs";
type Choice = {value:string;label:string};
type Result = {ok:true}|{ok:false;message:string};
type Props = {
 allowedCommands: readonly InventoryCommandKind[];
 choices: Partial<Record<InventoryFieldType,readonly Choice[]>>;
 submitCommand: (command:InventoryCommand,requestId:string)=>Promise<Result>;
 /** Optional specialised form for a command (e.g. lot-aware stock movements). */
 renderCommand?: (kind:InventoryCommandKind)=>ReactNode|null;
};
const fixed: Partial<Record<InventoryFieldType,readonly Choice[]>>={
 boolean:[{value:"false",label:"No"},{value:"true",label:"Sí"}],
 condition:[{value:"new",label:"Nuevo"},{value:"good",label:"Bueno"},{value:"fair",label:"Regular"},{value:"damaged",label:"Dañado"},{value:"lost",label:"Extraviado"},{value:"maintenance",label:"Mantenimiento"}],
 movement:[{value:"receive",label:"Entrada"},{value:"sale",label:"Venta"},{value:"consume",label:"Consumo interno"},{value:"waste",label:"Merma"},{value:"customer_return",label:"Devolución de cliente"},{value:"supplier_return",label:"Devolución a proveedor"}]
};
const selectionTypes: InventoryFieldType[]=["category","location","supplier","asset","member","product","lot","condition","movement","boolean","currency"];
const fieldClass="w-full min-w-0 rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
function InventoryForm({kind,choices,submitCommand}:{kind:InventoryCommandKind;choices:Props["choices"];submitCommand:Props["submitCommand"]}){
 const [values,setValues]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState<{kind:"error"|"success";message:string}|null>(null);
 const locked=useRef(false);
 const request=useRef<{fingerprint:string;id:string}|null>(null);
 const spec=specs[kind];
 async function handleSubmit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(locked.current)return;
  setStatus(null);let command:InventoryCommand;
  try{command=validateCommand(kind,values)}catch(error){setStatus({kind:"error",message:error instanceof Error?error.message:"Revisa los campos."});return}
  locked.current=true;setBusy(true);
  try{
   const fingerprint=JSON.stringify(command);
   if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
   const result=await submitCommand(command,request.current.id);
   if(result.ok){setStatus({kind:"success",message:"Operación confirmada."});setValues({});request.current=null;}
   else setStatus({kind:"error",message:result.message});
  }catch{setStatus({kind:"error",message:"No se pudo confirmar la operación. Reintenta sin cambiar los datos para conservar el identificador."});}
  finally{locked.current=false;setBusy(false);}
 }
 return <LocalizedClient><form onSubmit={handleSubmit} className="min-w-0 space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700" aria-label={spec.label}>
  <h3 className="text-lg font-semibold">{spec.label}</h3>
  <fieldset disabled={busy} className="grid min-w-0 gap-4 md:grid-cols-2">
   {spec.fields.map(([key,label,type,required])=>{
    const options=fixed[type]??choices[type];
    const isSelect=selectionTypes.includes(type);
    const numeric=["quantity","integer","version","scale"].includes(type);
    return <label key={key} className="min-w-0 space-y-1 text-sm font-medium"><span className="block">{label}{required?" *":""}</span>
     {isSelect?<select className={fieldClass} required={required} value={values[key]??""} onChange={e=>setValues(v=>({...v,[key]:e.target.value}))}>
      <option value="">Seleccionar</option>{(options??[]).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
     </select>:<input className={fieldClass} required={required} type={type==="email"?"email":"text"} inputMode={numeric?"numeric":undefined} value={values[key]??""} onChange={e=>setValues(v=>({...v,[key]:e.target.value}))}/>}
     {isSelect&&required&&!(options?.length)?<span className="block text-xs opacity-80">No hay opciones autorizadas disponibles.</span>:null}
    </label>;
   })}
  </fieldset>
  {status?<p role={status.kind==="error"?"alert":"status"} className="text-sm">{status.message}</p>:null}
  <button disabled={busy} type="submit" className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy?"Confirmando…":"Guardar"}</button>
 </form></LocalizedClient>;
}
export function InventoryOperationsForms({allowedCommands,choices,submitCommand,renderCommand}:Props){
 const [selected,setSelected]=useState<InventoryCommandKind|null>(null);
 const [submitting,setSubmitting]=useState(false);
 const current=selected&&allowedCommands.includes(selected)?selected:null;
 if(!allowedCommands.length)return <LocalizedClient><p className="text-sm">No tienes operaciones autorizadas.</p></LocalizedClient>;
 return <LocalizedClient><section className="min-w-0 space-y-4" aria-label="Operaciones de inventario">
  <div className="flex flex-wrap gap-2">{allowedCommands.map(kind=><button key={kind} type="button" disabled={submitting} aria-pressed={current===kind} onClick={()=>setSelected(kind)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{specs[kind].label}</button>)}</div>
  {current&&renderCommand?.(current)?renderCommand(current):current?<InventoryForm key={current} kind={current} choices={choices} submitCommand={async(command,requestId)=>{setSubmitting(true);try{return await submitCommand(command,requestId)}finally{setSubmitting(false)}}}/>:<p className="text-sm">Selecciona una operación.</p>}
 </section></LocalizedClient>;
}
