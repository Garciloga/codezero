'use client';
import LocalizedClient from "../../../components/localization/client";
import {useMemo,useState} from 'react';
import {
 ENTERPRISE_BASE_PLANS,ENTERPRISE_MODULES,ENTERPRISE_BUNDLES,
 quoteEnterpriseProposal,type EnterpriseBaseKey,type EnterpriseModuleKey,type EnterpriseBundleKey
} from '../../../../lib/enterprise-modular-pricing-proposal.ts';
import {proposalModuleDetails} from '../../../../lib/enterprise-feature-mapping-proposal.ts';
import styles from './quote.module.css';
import CustomerQuoteControls from './customer-quote-controls';
import { Checkbox } from "../../../ui";

const money=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
export default function ModularQuoteClient({organizationId,productionReadOnly=false,customerActionsEnabled,testCheckoutEnabled,testSeatPreviewEnabled,qaSeatRequestsEnabled}:{organizationId:string;productionReadOnly?:boolean;customerActionsEnabled:boolean;testCheckoutEnabled:boolean;testSeatPreviewEnabled:boolean;qaSeatRequestsEnabled:boolean}){
 const [base,setBase]=useState<EnterpriseBaseKey>('enterprise');
 const [seats,setSeats]=useState(5);
 const [bundle,setBundle]=useState<EnterpriseBundleKey|null>(null);
 const [modules,setModules]=useState<EnterpriseModuleKey[]>([]);
 const [serverResult,setServerResult]=useState<string|null>(null);
 const [checking,setChecking]=useState(false);
 const quote=useMemo(()=>quoteEnterpriseProposal({base,seats,bundle,modules}),[base,seats,bundle,modules]);
 const bundled=ENTERPRISE_BUNDLES.find(b=>b.key===bundle)?.modules??[];
 const toggle=(key:EnterpriseModuleKey)=>{
   if(bundled.some(k=>k===key))return;
   setModules(old=>old.includes(key)?old.filter(x=>x!==key):[...old,key]);
 };
 const checkServerQuote=async()=>{
  setChecking(true);setServerResult(null);
  try{
   const form=new FormData();
   form.set('organization_id',organizationId);
   form.set('base',base);form.set('seats',String(seats));
   form.set('bundle',bundle??'');form.set('modules',JSON.stringify(modules));
   const response=await fetch('/api/enterprise-modular/quote-preview',{method:'POST',body:form,credentials:'same-origin',cache:'no-store'});
   if(!response.ok){setServerResult('No fue posible verificar la simulación en el servidor.');return;}
   const data:unknown=await response.json();
   const verified=data as {status?:string;quote?:{annualPrepayCents?:number};canPurchase?:boolean};
   if(verified.status==='simulation_only'&&verified.canPurchase===false&&verified.quote?.annualPrepayCents===quote.annualPrepayCents)
     setServerResult('Simulación validada por Garciloga. No se generó ninguna compra.');
   else setServerResult('La cotización del servidor no coincide con la selección actual.');
  }catch{setServerResult('No se pudo conectar con la verificación de cotizaciones.');}
  finally{setChecking(false);}
 };
 const selectBase=(key:EnterpriseBaseKey)=>{
  setBase(key);
  if(key!=='enterprise'){setBundle(null);setModules([]);}
 };
 return <LocalizedClient><div className={styles.layout}>
   <div className={styles.options}>
     <section className={styles.panel} aria-labelledby="base-title">
       <h2 id="base-title">1. Elige tu plan</h2>
       <p className={styles.muted}>Precios propuestos por empleado al mes, pagando el año por adelantado.</p>
       <div className={styles.cards}>
       {ENTERPRISE_BASE_PLANS.map(p=><button type="button" key={p.key}
          className={base===p.key?styles.selected:styles.choice}
          aria-pressed={base===p.key} onClick={()=>selectBase(p.key)}>
         <strong>{p.name}</strong><span>{money(p.monthlySeatCents)} / seat</span>
       </button>)}
       </div>
     </section>
     <section className={styles.panel} aria-labelledby="seat-title">
       <h2 id="seat-title">2. ¿Cuántos empleados?</h2>
       <label className={styles.muted} htmlFor="enterprise-seats">Mínimo cinco licencias</label>
       <input className={styles.number} id="enterprise-seats" type="number" min={5} max={100000} step={1}
         value={seats} onChange={e=>{
           const n=Number(e.target.value);
           if(Number.isSafeInteger(n))setSeats(Math.max(5,Math.min(100000,n)));
         }}/>
     </section>
     {base==='enterprise'&&<>
       <section className={styles.panel} aria-labelledby="bundle-title">
         <h2 id="bundle-title">3. Elige un bundle</h2>
         <p className={styles.muted}>El bundle reemplaza el precio de Enterprise Base, no se suma a él.</p>
         <div className={styles.cards}>
           <button type="button" className={bundle===null?styles.selected:styles.choice} onClick={()=>setBundle(null)} aria-pressed={bundle===null}>Sin bundle</button>
           {ENTERPRISE_BUNDLES.map(b=><button type="button" key={b.key}
             className={bundle===b.key?styles.selected:styles.choice}
             aria-pressed={bundle===b.key} onClick={()=>setBundle(b.key)}>
              <strong>{b.name}</strong><span>{money(b.monthlySeatCents)} / seat</span>
            </button>)}
         </div>
       </section>
       <section className={styles.panel} aria-labelledby="modules-title">
         <h2 id="modules-title">4. Personaliza los módulos</h2>
         <p className={styles.muted}>Los módulos que forman parte de tu bundle aparecen incluidos sin duplicar cargos.</p>
         <div className={styles.modules}>
         {ENTERPRISE_MODULES.map(m=>{
           const included=bundled.some(key=>key===m.key);
           const checked=included||modules.includes(m.key);
           const detail=proposalModuleDetails(m.key);
           return <Checkbox key={m.key} className={styles.module} isSelected={checked} isDisabled={included} onChange={()=>toggle(m.key)}><span><strong>{m.name}</strong><small>{included?'Incluido en el bundle':`+${money(m.monthlySeatCents)} por seat/mes`}</small>
             <small>{detail.mapping.status==='needs_inventory'?'Inventario por validar':detail.gaps.some(x=>x.startsWith('PLANNED:'))?'Incluye funciones todavía planificadas':'Funcionalidades sujetas a conciliación'}</small></span></Checkbox>;
         })}
         </div>
       </section>
     </>}
   </div>
   <aside className={styles.summary} aria-label="Resumen de cotización">
     <p className={styles.eyebrow}>Cotización orientativa</p>
     <h2>Tu plataforma Garciloga</h2>
     <dl>
       <div><dt>Plan</dt><dd>{ENTERPRISE_BASE_PLANS.find(p=>p.key===base)?.name}</dd></div>
       <div><dt>Empleados</dt><dd>{seats}</dd></div>
       <div><dt>Bundle</dt><dd>{ENTERPRISE_BUNDLES.find(b=>b.key===bundle)?.name??'Ninguno'}</dd></div>
       <div><dt>Módulos incluidos</dt><dd>{quote.moduleKeys.length}</dd></div>
       <div><dt>Por empleado / mes</dt><dd>{money(quote.monthlyPerSeatCents)}</dd></div>
     </dl>
     <div className={styles.total}><span>Equivalente mensual</span><strong>{money(quote.monthlyEquivalentCents)}</strong></div>
     <div className={styles.total}><span>Total anual anticipado</span><strong>{money(quote.annualPrepayCents)}</strong></div>
     <p className={styles.muted}>MXN antes de IVA. El tope de $80 aplica solo a software elegible; consumo extraordinario de IA, terceros y Headhunting se cotizan por separado.</p>
     <p className={styles.notice} role="status">Propuesta no aprobada para venta. No crea órdenes, no cobra y no otorga permisos.</p>
     <button type="button" className={styles.verifyButton} onClick={checkServerQuote} disabled={checking}>{checking?'Verificando…':'Verificar simulación'}</button>
     {serverResult&&<p role="status" className={styles.notice}>{serverResult}</p>}
     {!productionReadOnly&&customerActionsEnabled&&<CustomerQuoteControls organizationId={organizationId} testCheckoutEnabled={testCheckoutEnabled} testSeatPreviewEnabled={testSeatPreviewEnabled} qaSeatRequestsEnabled={qaSeatRequestsEnabled}
       selection={{base,seats,bundle,modules}} annualPrepayCents={quote.annualPrepayCents}
       onLoad={request=>{
         setBase(request.base);setSeats(request.seats);
         setBundle(request.bundle??null);setModules([...(request.modules??[])]);
         setServerResult(null);
       }}/>}
     <a href="#base-title" className={styles.back}>Editar mi selección</a>
   </aside>
 </div></LocalizedClient>;
}
