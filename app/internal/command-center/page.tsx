import LocalizedContent from '../../components/localization/server';
import '../finance/finops/finops.css';
import {redirect,notFound} from 'next/navigation';
import {internalCenterEnabled} from '../../../lib/internal-feature';
import {getServerUser} from '../../../lib/supabase-server';
import {getInternalAccess} from '../../../lib/internal-access';
import {supportSession} from '../../../lib/support-session';
import {loadCommandCenter} from '../../../lib/command-center-server';
import {METRICS,freshness,formatMetric,type MetricDef} from '../../../lib/command-center';
export const dynamic='force-dynamic';
const groups:[MetricDef['group'],string][]=[['finance','Finanzas'],['customers','Clientes'],['learning','Uso y aprendizaje'],['support','Soporte'],['operations','Operación']];
const badge={fresh:['Al día','#0f766e'],stale:['Desactualizado','#b45309'],no_data:['Sin datos','#64748b'],not_applicable:['Consulta directa','#475569']} as const;
const sourceNames:Record<string,string>={ledger:'libro',finops:'FinOps',obligations:'obligaciones',stripe:'Stripe',alerts:'alertas',profiles:'cuentas',companies:'compañías',usage:'uso',learning:'aprendizaje',support:'soporte',ops:'trabajos',mail:'correo',bi:'BI'};
const money=(c:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(c/100);
/** Founder only: platform-wide figures, read on the server with service role and never exposed to staff roles. */
export default async function CommandCenter(){
 if(!internalCenterEnabled())notFound();
 const auth=await getServerUser();if(auth.error||!auth.data.user)redirect('/login');
 if(await supportSession())redirect('/dashboard');
 const access=await getInternalAccess(auth.data.user.id);if(!access.owner)redirect('/internal');
 const cc=await loadCommandCenter(),now=new Date(cc.generatedAt);
 const max=Math.max(1,...cc.trend.flatMap(t=>[t.income,t.expense]));
 return <LocalizedContent><main className="wrap finops-page"><div className="nav"><div><header className="gx-heading"><p className="gx-eyebrow">Administración de Garciloga · Fundador</p><h1>Centro de mando</h1></header><p>Indicadores reales de la plataforma con su fuente y frescura. «Sin datos» nunca se muestra como cero.</p></div><a className="btn secondary" href="/internal">Centro interno</a></div>
  {cc.errors.length>0&&<p role="alert">Fuentes no disponibles en esta consulta: {cc.errors.map(e=>sourceNames[e]??e).join(', ')}. Sus indicadores aparecen como «Sin datos».</p>}
  {groups.map(([g,label])=><section className="card" key={g}><h2>{label}</h2><div style={{display:'grid',gap:12,gridTemplateColumns:'repeat(auto-fill,minmax(min(100%,240px),1fr))'}}>{METRICS.filter(m=>m.group===g).map(m=>{const v=cc.values.get(m.id)!,f=freshness(m,v,now),[txt,color]=badge[f];
   return <article key={m.id} style={{border:'1px solid var(--line,#d8dee8)',borderRadius:12,padding:16,minWidth:0}}><p className="muted" style={{margin:0}}>{m.label}</p><strong className="stat" style={{display:'block',margin:'6px 0'}}>{formatMetric(m,v.value)}</strong>
    <span style={{display:'inline-block',fontSize:12,padding:'2px 8px',borderRadius:999,color:'#fff',background:color}}>{txt}</span>{v.partial&&<span className="muted" style={{fontSize:12}}> · parcial</span>}{v.note&&<p className="muted" style={{fontSize:13,margin:'6px 0 0'}}>{v.note}</p>}
    <details style={{marginTop:8}}><summary style={{fontSize:13}}>Definición y fuente</summary><p style={{fontSize:13}}>{m.definition}</p><p className="muted" style={{fontSize:12}}>{m.sources.map(s=>s.replace('public.','')).join(' · ')}{m.freshHours?` · frescura esperada ≤ ${m.freshHours} h`:''}{v.asOf?` · último dato ${v.asOf.slice(0,16).replace('T',' ')} UTC`:''}</p><a href={m.href} style={{fontSize:13}}>Abrir panel</a></details></article>;})}</div></section>)}
  <section className="card"><h2>Libro: ingresos y egresos por mes</h2><p className="muted">Últimos seis meses, neto sin IVA, según el libro financiero.</p>
   <svg role="img" aria-label="Ingresos y egresos por mes" viewBox="0 0 600 220" style={{width:'100%',maxWidth:720,height:'auto'}}>
    {cc.trend.map((t,i)=>{const x=20+i*96,hi=Math.round(t.income/max*160),he=Math.round(t.expense/max*160);return <g key={t.month}><rect x={x} y={180-hi} width={34} height={hi} rx={4} fill="#0f766e"><title>{`${t.month} ingresos ${money(t.income)}`}</title></rect><rect x={x+38} y={180-he} width={34} height={he} rx={4} fill="#b45309"><title>{`${t.month} egresos ${money(t.expense)}`}</title></rect><text x={x+36} y={200} textAnchor="middle" fontSize="12" fill="currentColor">{t.month}</text></g>;})}
    <line x1="10" y1="180" x2="590" y2="180" stroke="currentColor" strokeOpacity=".3"/></svg>
   <p className="muted" style={{fontSize:13}}><span style={{color:'#0f766e'}}>■</span> Ingresos · <span style={{color:'#b45309'}}>■</span> Egresos · {cc.trend.every(t=>!t.income&&!t.expense)?'Aún no hay registros en el libro.':'Pasa el cursor sobre una barra para ver el importe.'}</p></section>
  <p className="muted" style={{fontSize:13}}>Generado {cc.generatedAt.slice(0,16).replace('T',' ')} UTC. Contrato de cada indicador: <code>lib/command-center.ts</code>; inventario de datos: <code>docs/data/DATA_INVENTORY_20261022.md</code>.</p>
 </main></LocalizedContent>;
}
