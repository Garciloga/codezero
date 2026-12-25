"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import {createInventorySetupTransport,type SetupChoice} from "../../lib/inventory/setup-transport.mjs";
import {createInventoryTransport} from "../../lib/inventory/transport.mjs";
import {setupFields,type SetupKind} from "../../lib/inventory/setup-fields.mjs";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
type Props={organizationId:string;scope:InventoryScopeId;rpc:InventoryRpc;onBusy:(busy:boolean)=>void;onSaved:()=>void};
type Choice={value:string;label:string};
const catalogKinds=["branches","locations","members","categories"] as const;
type CatalogKind=typeof catalogKinds[number];
type Catalog=Record<CatalogKind,SetupChoice[]>;
type Cursors=Record<CatalogKind,string|null>;
const kinds:{id:SetupKind;label:string}[]=[{id:"location",label:"Ubicaciones"},{id:"category",label:"Categorías"},{id:"default_categories",label:"Categorías predeterminadas"},{id:"grant",label:"Permisos"},{id:"reorder",label:"Reposición"}];
const types:Choice[]=[{value:"warehouse",label:"Almacén"},{value:"office",label:"Oficina"},{value:"store_floor",label:"Piso de ventas"},{value:"zone",label:"Zona"},{value:"shelf",label:"Estantería"}];
const yesNo=[{value:"true",label:"Sí"},{value:"false",label:"No"}];
const fieldClass="w-full min-w-0 rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
const options=(rows:SetupChoice[])=>rows.map(r=>({value:r.id,label:r.label}));
function InventorySetupBody({organizationId,scope,rpc,onBusy,onSaved}:Props){
 const adapter=useMemo(()=>createInventorySetupTransport(rpc,organizationId,scope),[rpc,organizationId,scope]);
 const transport=useMemo(()=>createInventoryTransport(rpc,organizationId),[rpc,organizationId]);
 const [kind,setKind]=useState<SetupKind>("location");
 const [values,setValues]=useState<Record<string,string>>({});
 const [catalog,setCatalog]=useState<Catalog|null>(null);
 const [cursors,setCursors]=useState<Cursors|null>(null);
 const [catalogLoading,setCatalogLoading]=useState(false);
 const [products,setProducts]=useState<Choice[]>([]);
 const [productCursor,setProductCursor]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);const [productLoading,setProductLoading]=useState(false);
 const [error,setError]=useState<string|null>(null);const [notice,setNotice]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);const [refresh,setRefresh]=useState(0);
 const lock=useRef(false);const request=useRef<{fingerprint:string;id:string}|null>(null);
 useEffect(()=>{
  let active=true;
  setLoading(true);setCatalog(null);setCursors(null);
  Promise.all(catalogKinds.map(name=>adapter.read(name,{limit:100}))).then(([b,l,m,c])=>{
   if(active){
    setCatalog({branches:b.items,locations:l.items,members:m.items,categories:c.items});
    setCursors({branches:b.nextCursor,locations:l.nextCursor,members:m.nextCursor,categories:c.nextCursor});
    setError(null);
   }
  }).catch(()=>{if(active)setError("No se pudo cargar la configuración.")})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false};
 },[adapter,refresh]);
 async function loadCatalogPage(){
  if(!cursors||catalogLoading)return;
  setCatalogLoading(true);setError(null);
  try{
   const pages=await Promise.all(catalogKinds.map(async name=>{
    const after=cursors[name];
    return {name,page:after?await adapter.read(name,{after,limit:100}):null};
   }));
   setCatalog(current=>{
    if(!current)return current;
    const result={...current};
    for(const {name,page} of pages)if(page)result[name]=[...current[name],...page.items];
    return result;
   });
   const next={...cursors};
   for(const {name,page} of pages)if(page)next[name]=page.nextCursor;
   setCursors(next);
  }catch{setError("No se pudieron cargar más opciones de configuración.")}finally{setCatalogLoading(false)}
 }
 const loc=values.location_id;
 useEffect(()=>{
  let active=true;
  setProducts([]);setProductCursor(null);setProductLoading(false);
  if(kind!=="reorder"||!loc)return;
  setProductLoading(true);
  transport.lookup(loc,scope,"product",{limit:100}).then(page=>{
   if(active){setProducts(page.items);setProductCursor(page.nextCursor)}
  }).catch(()=>{if(active)setError("No se pudo consultar el catálogo de productos.")})
   .finally(()=>{if(active)setProductLoading(false)});
  return()=>{active=false};
 },[transport,scope,kind,loc,refresh]);
 async function loadProductPage(){
  if(!loc||!productCursor||productLoading)return;
  setProductLoading(true);setError(null);
  try{
   const page=await transport.lookup(loc,scope,"product",{after:productCursor,limit:100});
   setProducts(current=>[...current,...page.items]);
   setProductCursor(page.nextCursor);
  }catch{setError("No se pudieron cargar más productos.")}finally{setProductLoading(false)}
 }
 function change(key:string,value:string){setValues(v=>({...v,[key]:value,...(key==="branch_id"||key==="kind"?{parent_id:""}:{}),...(key==="location_id"?{product_id:""}:{})}));}
 function select(key:string,label:string,items:Choice[],required=true){return <label className="space-y-1 text-sm font-medium"><span className="block">{label}</span><select className={fieldClass} value={values[key]??""} required={required} onChange={e=>change(key,e.target.value)}><option value="">Seleccionar</option>{items.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
 function input(key:string,label:string,required=true,type="text"){return <label className="space-y-1 text-sm font-medium"><span className="block">{label}</span><input className={fieldClass} type={type} inputMode={type==="number"?"numeric":undefined} min={type==="number"?0:undefined} step={type==="number"?1:undefined} required={required} value={values[key]??""} onChange={e=>change(key,e.target.value)}/></label>}
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(lock.current||!catalog||loading||productLoading)return;setError(null);setNotice(null);
 let fields:ReturnType<typeof setupFields>;try{fields=setupFields(kind,values)}catch(e){setError(e instanceof Error?e.message:"Revisa los datos");return}
 lock.current=true;setBusy(true);onBusy(true);
 try{const fingerprint=JSON.stringify([kind,fields]);if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
 const result=await adapter.save(kind,fields,request.current.id);
 if(!result.ok){setError(result.message);return}
 request.current=null;setNotice(kind==="default_categories"?("Categorías agregadas: "+String(result.insertedCategories??0)):"Configuración confirmada.");setValues({});setRefresh(v=>v+1);onSaved();
 }catch{setError("No se pudo confirmar el cambio. Reintenta con los mismos datos.")}finally{lock.current=false;setBusy(false);onBusy(false)}
 }
 const parents=catalog?.locations.filter(l=>l.details.branch_id===values.branch_id&&(values.kind==="zone"?["warehouse","office","store_floor"].includes(String(l.details.kind)):["warehouse","office","store_floor","zone"].includes(String(l.details.kind))))??[];
 return <LocalizedClient><section className="min-w-0 space-y-4" aria-label="Ajustes de inventario">
 <header><h2 className="text-lg font-semibold">Ajustes de inventario</h2><p className="text-sm opacity-80">Configura ubicaciones, categorías y reglas de acceso por módulo.</p></header>
 <div className="flex flex-wrap gap-2">{kinds.map(k=><button key={k.id} type="button" disabled={busy||productLoading||catalogLoading} aria-pressed={kind===k.id} onClick={()=>{setKind(k.id);setValues({});setNotice(null);setError(null)}} className="rounded-xl border px-3 py-2 text-sm aria-pressed:border-emerald-600">{k.label}</button>)}</div>
 {loading?<p role="status">Cargando opciones…</p>:!catalog?<button type="button" onClick={()=>setRefresh(v=>v+1)} className="underline">Reintentar consulta</button>:<form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
 {cursors&&Object.values(cursors).some(Boolean)?<button type="button" className="rounded-xl border px-3 py-2 text-sm" disabled={busy||catalogLoading} onClick={loadCatalogPage}>{catalogLoading?"Cargando opciones…":"Cargar más opciones de configuración"}</button>:null}
 <fieldset disabled={busy||productLoading||catalogLoading} className="grid gap-3 md:grid-cols-2">
 {kind==="location"?<>{select("branch_id","Sucursal",options(catalog.branches))}{select("kind","Tipo de ubicación",types)}{["zone","shelf"].includes(values.kind)?select("parent_id","Ubicación superior",options(parents)):null}{input("code","Código")}{input("name","Nombre")}{select("responsible_user_id","Responsable",options(catalog.members),false)}{select("deputy_user_id","Suplente",options(catalog.members),false)}{input("contact_email","Correo de contacto",false,"email")}{input("contact_phone","Teléfono de contacto",false)}</>:null}
 {kind==="category"?<>{input("name","Nombre de categoría")}<p className="text-sm">Categorías disponibles: {catalog.categories.map(c=>c.label).join(", ")||"Ninguna"}</p></>:null}
 {kind==="default_categories"?<p className="text-sm md:col-span-2">Agrega las categorías sugeridas sin duplicar las existentes.</p>:null}
 {kind==="grant"?<><p className="text-sm md:col-span-2">Esta operación sustituye los cuatro permisos de la persona en la ubicación. Selecciona cada permiso expresamente. No cambia su licencia.</p>{select("location_id","Ubicación",options(catalog.locations))}{select("user_id","Colaborador",options(catalog.members.filter(m=>!["owner","admin"].includes(String(m.details.role)))))}{select("can_view","Consultar",yesNo)}{select("can_operate","Operar",yesNo)}{select("can_approve","Autorizar",yesNo)}{select("can_view_cost","Consultar costos",yesNo)}</>:null}
 {kind==="reorder"?<>{select("location_id","Ubicación",options(catalog.locations))}{select("product_id","Producto",products)}{productCursor?<button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={loadProductPage}>Cargar más productos</button>:null}<p className="text-sm md:col-span-2">Las cantidades se expresan en unidades base enteras. Esta acción sustituye la política anterior.</p>{input("minimum_units","Mínimo",true,"number")}{input("target_units","Objetivo",true,"number")}{input("safety_units","Stock de seguridad",true,"number")}{input("lead_days","Días de entrega",true,"number")}</>:null}
 </fieldset>
 <button type="submit" disabled={busy||productLoading||catalogLoading} className="rounded-xl bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy?"Guardando…":"Guardar configuración"}</button>
 </form>}
 {error?<p role="alert" className="text-sm">{error}</p>:null}{notice?<p role="status" className="text-sm">{notice}</p>:null}
 </section></LocalizedClient>;
}
export function InventorySetupPanel(props:Props){return <InventorySetupBody key={props.organizationId+":"+props.scope} {...props}/>}
