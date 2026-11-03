type LinkRow={id:string;pipeline_stage:string};
type HireRow={id:string;hired_at:string;status:string;guarantee_end_at:string|null};
type InvoiceRow={id:string;mode:string;state:string;amount_cents:number;tax_cents:number|null;total_cents:number|null;refunded_cents:number};
type Props={
 startedAt:string;openings:number;currency:string;links:LinkRow[];hires:HireRow[];invoices:InvoiceRow[];
};
export default function CaseOutcomes({startedAt,openings,currency,links,hires,invoices}:Props){
 const hired=hires.filter(x=>x.status!=='replaced').length;
 const active=hires.filter(x=>x.status==='active').length;
 const guarantee=hires.filter(x=>x.guarantee_end_at&&x.guarantee_end_at>=new Date().toISOString().slice(0,10)&&!['replaced','closed'].includes(x.status)).length;
 const replacements=hires.filter(x=>x.status==='replacement_requested'||x.status==='replacement_started').length;
 const paid=invoices.filter(x=>x.mode==='live'&&x.state==='paid');
 const collected=paid.reduce((n,x)=>n+Math.max(0,Number(x.total_cents??0)-Number(x.refunded_cents??0)),0);
 const tax=paid.reduce((n,x)=>n+Number(x.tax_cents??0),0);
 const uncollected=invoices.filter(x=>x.mode==='live'&&['open','payment_failed'].includes(x.state))
  .reduce((n,x)=>n+Number(x.total_cents??0),0);
 const placements=hires.map(h=>Math.max(0,Math.round((Date.parse(h.hired_at)-Date.parse(startedAt))/86400000)))
  .filter(Number.isFinite);
 const average=placements.length?Math.round(placements.reduce((a,b)=>a+b,0)/placements.length):null;
 const money=(v:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(v/100);
 return <section className="card" style={{display:'grid',gap:12}}>
  <h2>Resultados del servicio · expediente empresarial</h2>
  <p>Indicadores operativos del encargo y facturación conciliada por Stripe. Los importes TEST no son ingresos reales. El cálculo no implica pronóstico de contratación.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>
   <article><small>Prospectos asociados</small><h3>{links.length}</h3></article>
   <article><small>Plazas cubiertas</small><h3>{hired} / {openings}</h3></article>
   <article><small>Contrataciones activas</small><h3>{active}</h3></article>
   <article><small>Días promedio hasta contratación</small><h3>{average??'Sin datos'}</h3></article>
   <article><small>Garantías vigentes</small><h3>{guarantee}</h3></article>
   <article><small>Reemplazos en curso</small><h3>{replacements}</h3></article>
   <article><small>Cobros reales conciliados (con impuestos)</small><h3>{money(collected)}</h3></article>
   <article><small>Impuestos de facturas LIVE pagadas</small><h3>{money(tax)}</h3></article>
   <article><small>Facturas LIVE pendientes (con impuestos)</small><h3>{money(uncollected)}</h3></article>
  </div>
 </section>;
}
