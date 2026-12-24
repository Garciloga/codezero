import LocalizedClient from "../../app/components/localization/client";
import styles from "./inventory.module.css";

type Accessory={id:string;tag:string;name:string;serial?:string|null};
type Asset={id:string;tag:string;name:string;manufacturer?:string|null;model?:string|null;serial?:string|null;status:"assigned"|"loaned";condition:"new"|"good"|"fair"|"damaged"|"lost"|"maintenance";due_at?:string|null;accessories:readonly Accessory[]};
const conditions={new:"Nuevo",good:"Bueno",fair:"Regular",damaged:"Dañado",lost:"Extraviado",maintenance:"Mantenimiento"};
export function MyInventoryAssets({items,nextPageHref}:{items:readonly Asset[];nextPageHref?:string}){
 return <LocalizedClient><section aria-label="Mis activos" className="min-w-0 space-y-4">
  <header className={`rounded-3xl p-5 sm:p-6 ${styles.hero}`}><h2 className="text-xl font-semibold">Mis activos</h2><p className="text-sm opacity-80">Consulta los equipos y accesorios que tienes asignados.</p></header>
  {items.length===0?<p className="rounded-2xl border border-slate-300/60 p-4 text-sm dark:border-slate-700">No tienes activos asignados.</p>:
  <ul className="grid gap-3 sm:grid-cols-2">
   {items.map(item=><li key={item.id} className="min-w-0 rounded-2xl border border-slate-300/60 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-900/50">
    <div className="flex flex-wrap items-start justify-between gap-2"><h3 translate="no" className="min-w-0 break-words font-semibold">{item.name}</h3><span className="rounded-full border border-emerald-600/30 px-2 py-1 text-xs">{item.status==="loaned"?"Préstamo":"Asignado"}</span></div>
    <dl className="mt-3 space-y-1 text-sm"><div><dt className="inline opacity-70">Código: </dt><dd translate="no" className="inline break-all">{item.tag}</dd></div>
     {item.serial?<div><dt className="inline opacity-70">Serie: </dt><dd translate="no" className="inline break-all">{item.serial}</dd></div>:null}
     <div><dt className="inline opacity-70">Condición: </dt><dd className="inline">{conditions[item.condition]}</dd></div>
     {item.due_at?<div><dt className="inline opacity-70">Vence: </dt><dd className="inline"><time dateTime={item.due_at}>{item.due_at.slice(0,10)} (UTC)</time></dd></div>:null}
    </dl>
    {item.accessories.length>0?<div className="mt-4 border-t border-slate-300/60 pt-3 dark:border-slate-700"><h4 className="text-sm font-medium">Accesorios bajo tu custodia</h4><ul className="mt-2 space-y-2 text-sm">{item.accessories.map(a=><li key={a.id} className="break-words"><span translate="no">{a.name}</span> · <span translate="no">{a.tag}</span>{a.serial?" · "+a.serial:""}</li>)}</ul></div>:null}
   </li>)}
  </ul>}
  {nextPageHref?<a href={nextPageHref} className="inline-block rounded-xl border border-emerald-600 px-4 py-2 text-sm font-semibold">Siguiente página</a>:null}
 </section></LocalizedClient>;
}
