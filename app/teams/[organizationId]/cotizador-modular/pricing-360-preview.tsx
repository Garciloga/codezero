'use client';
import {useState} from 'react';
import Link from 'next/link';
import LocalizedContent from '../../../components/localization/client';
import catalog from '../../../../lib/commercial/pricing-360-v2.json';
import {moduleDisposition,quotePricing360} from '../../../../lib/commercial/pricing-360-quote.mjs';
import Pricing360QaCheckout from './pricing-360-qa-checkout';
import Pricing360LiveCheckout from './pricing-360-live-checkout';
import Pricing360BillingSetup from './pricing-360-billing-setup';
import styles from './quote.module.css';

const money=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
const unitLabels:Record<string,string>={seat:'por empleado',seat_and_usage:'por empleado y consumo',specialist_license:'por licencia especializada',organization:'por organización',branch:'por sucursal',case_and_usage:'por expediente y consumo',organization_and_usage:'por organización y consumo',contract:'según contrato',separate_contract:'contratación independiente'};
export default function Pricing360Preview({organizationId,qaCheckoutEnabled=false,liveCheckoutEnabled=false,customerSetupAvailable=false}:{organizationId?:string;qaCheckoutEnabled?:boolean;liveCheckoutEnabled?:boolean;customerSetupAvailable?:boolean}){
 const [key,setKey]=useState('360');
 const [seats,setSeats]=useState('5');
 const [interval,setInterval]=useState<'month'|'year'>('year');
 const [modules,setModules]=useState<string[]>([]);
 const plan=catalog.plans.find(p=>p.key===key)??catalog.plans[3];
 const number=Number(seats);
 const valid=seats.trim()!==''&&Number.isSafeInteger(number)&&number>=plan.minSeats&&number<=(plan.maxSeats??100000);
 const quote=valid?quotePricing360(catalog,{plan:plan.key,seats:number,interval,modules}):null;
 const included=catalog.modules.filter(m=>['limited','included_target'].includes(moduleDisposition(catalog,plan.key,m.key)));
 const extra=catalog.modules.filter(m=>moduleDisposition(catalog,plan.key,m.key)==='separate_quote');
 function selectPlan(next:string){
  const p=catalog.plans.find(x=>x.key===next);
  if(!p)return;
  setKey(next);setModules([]);
  setSeats(String(Math.min(p.maxSeats??100000,Math.max(p.minSeats,Number.isSafeInteger(number)?number:p.minSeats))));
 }
 return <LocalizedContent><div className={styles.layout}>
  <div className={styles.options}>
   <section className={styles.panel} aria-labelledby="pricing-v2-plans">
    <h2 id="pricing-v2-plans">1. Elige tu nuevo plan</h2>
    <p className={styles.muted}>Precios de referencia del nuevo catálogo empresarial. La disponibilidad de cada prestación debe confirmarse en la propuesta comercial.</p>
    <div className={styles.cards}>{catalog.plans.map(p=><button key={p.key} type="button" className={key===p.key?styles.selected:styles.choice} aria-pressed={key===p.key} onClick={()=>selectPlan(p.key)}><strong>{p.label}</strong><span>{p.customQuote?'Desde ':''}{money(interval==='year'?p.annualMonthlyCents:p.monthlyCents)} MXN / empleado / mes</span></button>)}</div>
   </section>
   <section className={styles.panel} aria-labelledby="pricing-v2-quantity">
    <h2 id="pricing-v2-quantity">2. Empleados y periodo</h2>
    <label htmlFor="pricing-v2-seats">Empleados totales</label>
    <input id="pricing-v2-seats" className={styles.number} type="number" min={plan.minSeats} max={plan.maxSeats??100000} step={1} value={seats} onChange={e=>setSeats(e.target.value)} aria-invalid={!valid}/>
    {!valid&&<p role="alert">Introduce entre {plan.minSeats} y {plan.maxSeats??100000} empleados.</p>}
    <div className={styles.cards}>{(['month','year'] as const).map(i=><button type="button" key={i} className={i===interval?styles.selected:styles.choice} aria-pressed={i===interval} onClick={()=>setInterval(i)}>{i==='year'?'Anual · 20% de descuento':'Mensual · sin compromiso anual'}</button>)}</div>
   </section>
   <section className={styles.panel}><h2>3. Alcance previsto del plan</h2><p className={styles.muted}>Distribución comercial objetivo, no confirmación de acceso activo. No se vuelve a cobrar un módulo incluido en el plan.</p><ul>{included.map(m=><li key={m.key}>{m.label}{plan.key==='free'?' · acceso limitado':''}</li>)}</ul></section>
   {extra.length>0&&<section className={styles.panel}><h2>4. Módulos adicionales</h2><p className={styles.muted}>Selecciona los módulos que quieres cotizar. Los precios adicionales requieren confirmación y no se suman como si fueran gratuitos.</p><div className={styles.modules}>{extra.map(m=><label key={m.key} className={styles.module}><input type="checkbox" checked={modules.includes(m.key)} onChange={e=>setModules(old=>e.target.checked?[...old,m.key]:old.filter(k=>k!==m.key))}/><span><strong>{m.label}</strong><small>{unitLabels[m.unit]??'Según alcance'} · Por cotizar</small></span></label>)}</div></section>}
  </div>
  <aside className={styles.summary} aria-live="polite"><h2>Tu estimación comercial</h2>{quote?<><dl><div><dt>Plan</dt><dd>{plan.label}</dd></div><div><dt>Empleados</dt><dd>{quote.seats}</dd></div><div><dt>Por empleado al mes</dt><dd>{money(quote.monthlyPerSeatCents)}</dd></div><div><dt>Equivalente mensual</dt><dd>{money(quote.monthlyEquivalentCents)}</dd></div></dl><div className={styles.total}><span>{interval==='year'?'Base anual anticipada':'Base mensual'}</span><strong>{plan.customQuote?'Desde ':''}{money(quote.baseIntervalCents)} MXN</strong></div>{interval==='year'&&quote.annualSavingsCents>0&&<p>Ahorro anual frente al pago mensual: {money(quote.annualSavingsCents)} MXN.</p>}{quote.pendingModules.length>0&&<p>{quote.pendingModules.length} módulo(s) adicional(es) pendientes de cotización.</p>}<p className={styles.notice}>Estimación de base antes de impuestos. {quote.requiresCustomQuote?'El importe final depende de la propuesta comercial. ':'El importe final y las prestaciones requieren confirmación. '}No se genera ningún cobro al simular ni se cambia tu contrato.</p></>:<p>Corrige la cantidad de empleados para calcular.</p>}{liveCheckoutEnabled&&organizationId&&quote&&['essential','professional','360'].includes(plan.key)&&number>=5&&number<=999&&modules.length===0&&<Pricing360LiveCheckout key={plan.key+':'+interval+':'+seats} org={organizationId} plan={plan.key} interval={interval} seats={number} baseCents={quote.baseIntervalCents}/>}
  {customerSetupAvailable&&organizationId&&<Pricing360BillingSetup organizationId={organizationId}/>}
  {qaCheckoutEnabled&&organizationId&&quote&&['essential','professional','360'].includes(plan.key)&&number>=5&&number<=999&&modules.length===0&&<Pricing360QaCheckout key={plan.key+':'+interval+':'+seats} org={organizationId} plan={plan.key} interval={interval} seats={number} baseCents={quote.baseIntervalCents}/>}<Link className={styles.back} href="/contact">Solicitar una propuesta comercial</Link></aside>
 </div></LocalizedContent>;
}
