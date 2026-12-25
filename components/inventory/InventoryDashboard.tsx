import LocalizedClient from "../../app/components/localization/client";
// Presentational component only. Pass validated server-authorized data.
import {Donut} from "../../app/components/emerald/charts";
type InventoryLocation = {
 id: string; name: string; branchId: string;
 asset_count: number; assigned_count: number; stored_count: number; attention_count: number;
 product_count: number; low_stock_count: number; out_of_stock_count: number; open_purchase_count: number;
};
type Counts = Pick<InventoryLocation, "asset_count"|"assigned_count"|"stored_count"|"attention_count"|"product_count"|"low_stock_count"|"out_of_stock_count"|"open_purchase_count">;
export type InventoryDashboardModel = {
 scope: "assets"|"operations"; locations: readonly InventoryLocation[]; totals: Counts; empty: boolean;
};
type Labels = {
 title: string; description: string; emptyTitle: string; emptyDescription: string;
 locations: string; location: string; assetCount: string; assigned: string; stored: string;
 attention: string; products: string; lowStock: string; outOfStock: string; openPurchases: string;
};
const es: Labels = {
 title:"Inventory 360°",description:"Control de recursos por ubicación",emptyTitle:"Sin ubicaciones disponibles",
 emptyDescription:"No hay ubicaciones autorizadas para este inventario.",locations:"Ubicaciones autorizadas",location:"Ubicación",
 assetCount:"Activos registrados",assigned:"Asignados o prestados",stored:"En resguardo",attention:"Requieren atención",
 products:"Productos por ubicación",lowStock:"Stock bajo",outOfStock:"Agotados",openPurchases:"Pedidos abiertos"
};
const numberFormat=(n:number,locale:string)=>new Intl.NumberFormat(locale).format(n);
export function InventoryDashboard({model,labels=es,locale="es-MX"}:{model:InventoryDashboardModel;labels?:Labels;locale?:string}){
 const t=model.totals;
 const stats=model.scope==="assets"?
 [{label:labels.assetCount,value:t.asset_count},{label:labels.assigned,value:t.assigned_count},{label:labels.stored,value:t.stored_count},{label:labels.attention,value:t.attention_count}]:
 [{label:labels.products,value:t.product_count},{label:labels.lowStock,value:t.low_stock_count},{label:labels.outOfStock,value:t.out_of_stock_count},{label:labels.openPurchases,value:t.open_purchase_count}];
 return <LocalizedClient><section className="w-full min-w-0 space-y-6" aria-label={labels.title}>
  <header className="space-y-1"><p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{model.scope==="assets"?"Assets":"Operations"}</p><h2 className="text-2xl font-semibold tracking-tight">{labels.title}</h2><p translate="no" className="text-sm opacity-80">{labels.description}</p></header>
  {model.empty?<div className="rounded-2xl border border-slate-300/60 bg-white/60 p-6 dark:border-slate-700 dark:bg-slate-900/50"><h3 className="font-semibold">{labels.emptyTitle}</h3><p className="mt-2 text-sm opacity-80">{labels.emptyDescription}</p></div>:<>
   <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {stats.map(s=><article key={s.label} className="min-w-0 rounded-2xl border border-slate-300/60 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-900/50"><p className="break-words text-sm opacity-80">{s.label}</p><p className="mt-2 break-words text-2xl font-semibold tabular-nums">{numberFormat(s.value,locale)}</p></article>)}
   </div>
   {model.scope==="assets"&&t.asset_count>0&&(t.assigned_count+t.stored_count+t.attention_count)>0&&<div className="ep2-donut-row rounded-2xl border p-4">
    <Donut label={labels.assetCount} value={numberFormat(t.asset_count,locale)} caption={labels.assetCount} size={150}
     segments={[{label:labels.assigned,value:t.assigned_count,tone:"primary"},{label:labels.stored,value:t.stored_count,tone:"secondary"},{label:labels.attention,value:t.attention_count,tone:"warning"}]}/>
    <ul className="ep2-legend">
     <li style={{["--dot" as string]:"#10B981"}}><span>{labels.assigned}</span><b>{numberFormat(t.assigned_count,locale)}</b></li>
     <li style={{["--dot" as string]:"#0B4037"}}><span>{labels.stored}</span><b>{numberFormat(t.stored_count,locale)}</b></li>
     <li style={{["--dot" as string]:"#F5B83D"}}><span>{labels.attention}</span><b>{numberFormat(t.attention_count,locale)}</b></li>
    </ul>
   </div>}
   <section aria-label={labels.locations} className="space-y-3"><h3 className="text-lg font-semibold">{labels.locations}</h3>
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
     {model.locations.map(l=><article key={l.id} className="min-w-0 rounded-2xl border border-slate-300/60 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-900/50"><h4 translate="no" className="break-words font-semibold">{l.name}</h4><dl className="mt-4 space-y-2 text-sm">
      {(model.scope==="assets"?[[labels.assetCount,l.asset_count],[labels.assigned,l.assigned_count],[labels.stored,l.stored_count],[labels.attention,l.attention_count]]:[[labels.products,l.product_count],[labels.lowStock,l.low_stock_count],[labels.outOfStock,l.out_of_stock_count],[labels.openPurchases,l.open_purchase_count]]).map(([label,n])=><div key={label} className="flex justify-between gap-3"><dt className="min-w-0 break-words">{label}</dt><dd className="shrink-0 font-medium tabular-nums">{numberFormat(Number(n),locale)}</dd></div>)}
     </dl></article>)}
    </div>
   </section>
  </>}
 </section></LocalizedClient>;
}
