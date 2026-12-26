'use client';
import LocalizedClient from '../../components/localization/client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {PUBLIC_TERMS_VERSION} from '../../../lib/legal-document-version';
type Summary={id:string;companyName:string;coreModules:string[];extraModules:string[];seats:number;monthlySeatCents:number;expiresAt:string;monthly:{subtotalCents:number};annual:{subtotalCents:number}};
const money=(n:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n/100);
async function post(body:Record<string,unknown>){
 const r=await fetch('/api/commercial/custom-offers',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json();
 if(!r.ok)throw Error(r.status===401?'AUTH_REQUIRED':data.error??'UNAVAILABLE');
 return data;
}
export default function OfferRecipient({modules,paymentsReleased}:{modules:{key:string;label:string}[];paymentsReleased:boolean}){
 const [token,setToken]=useState(''),[offer,setOffer]=useState<Summary|null>(null),[interval,setInterval]=useState<'month'|'year'>('month');
 const [statusId,setStatusId]=useState(''),[status,setStatus]=useState<{status:string;organizationId:string|null}|null>(null);
 const [terms,setTerms]=useState(false),[authorized,setAuthorized]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[authRequired,setAuthRequired]=useState(false);
 useEffect(()=>{
  // A fragment is never sent to the origin or a referrer. Keep it out of
  // persistent browser storage. Reopen the original link after signing in.
  const params=new URLSearchParams(window.location.search);
  const id=params.get('offer_id');
  if(id&&/^[0-9a-f-]{36}$/i.test(id)&&['processing','cancel'].includes(params.get('custom_offer')??'')){setStatusId(id);return;}
  const t=window.location.hash.slice(1);
  if(/^[A-Za-z0-9_-]{43}$/.test(t)){setToken(t);window.history.replaceState(null,'',window.location.pathname+window.location.search);}
  else setError('Abre la liga privada original que recibiste de Garciloga.');
 },[]);
 const label=(key:string)=>modules.find(m=>m.key===key)?.label??key;
 async function open(){
  if(!token||busy)return;setBusy(true);setError('');setAuthRequired(false);
  try{setOffer(await post({action:'claim',token}));setToken('');}
  catch(e){if(e instanceof Error&&e.message==='AUTH_REQUIRED'){setAuthRequired(true);setError('Inicia sesión con el correo autorizado y vuelve a abrir la liga original.');}
   else setError('No fue posible abrir la propuesta. Comprueba la vigencia y el correo autorizado.');}
  finally{setBusy(false);}
 }
 async function refreshStatus(){
  if(!statusId||busy)return;setBusy(true);setError('');setAuthRequired(false);
  try{const result=await post({action:'status',offerId:statusId});setStatus(result);}
  catch(e){if(e instanceof Error&&e.message==='AUTH_REQUIRED'){setAuthRequired(true);setError('Inicia sesión y vuelve a esta página.');}else setError('No fue posible consultar el estado de la contratación.');}
  finally{setBusy(false);}
 }
 async function pay(){
  if(!paymentsReleased||!offer||!terms||!authorized||busy)return;
  setBusy(true);setError('');
  try{
   const data=await post({action:'checkout',offerId:offer.id,interval,organizationId:null,termsAccepted:true,paymentAuthorization:true,termsVersion:PUBLIC_TERMS_VERSION});
   const url=new URL(data.url);
   if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.port)throw Error('INVALID_URL');
   window.location.assign(url.toString());
  }catch{setError('No se pudo iniciar el pago. Consulta a Garciloga; no repitas una contratación ya pagada.');}
  finally{setBusy(false);}
 }
 if(statusId)return <LocalizedClient><section className="card"><h2>Estado de tu contratación</h2>
 <p>La confirmación de Stripe no activa por sí sola tu empresa. Consulta el estado registrado por Garciloga.</p>
 {status&&<p role="status">{status.status==='active'?'Tu empresa está activada.':status.status==='financial_review'?'Tu contratación requiere una revisión financiera. Contacta a Garciloga.':status.status==='paid_awaiting_invoice'?'Stripe confirmó el pago de la sesión. Garciloga está verificando la factura.':status.status==='pending'?'El pago todavía está pendiente de confirmación.':status.status==='failed'?'El pago no se completó. Consulta a Garciloga antes de intentar otra contratación.':status.status==='expired_unpaid'?'La sesión venció sin pago. Solicita una nueva propuesta a Garciloga.':status.status==='canceled'?'Contratación cancelada.':status.status==='past_due'?'Pago pendiente o vencido.':'La contratación aún no está activada.'}</p>}
 {status?.status==='active'&&status.organizationId&&<p><Link className="btn" href={'/teams/'+status.organizationId+'/mi-plan'}>Acceder a mi empresa</Link></p>}
 <button className="btn secondary" disabled={busy} onClick={refreshStatus}>{busy?'Consultando…':'Consultar estado'}</button>
 {authRequired&&<p><Link href="/login">Iniciar sesión</Link></p>}{error&&<p role="alert">{error}</p>}</section></LocalizedClient>;
 if(!offer)return <LocalizedClient><section className="card"><h2>Acceso a tu propuesta</h2>
 <p>Usa tu cuenta con el correo al que se dirigió la propuesta. La liga no autoriza el acceso a otros usuarios.</p>
 {token&&!authRequired&&<button className="btn" disabled={busy} onClick={open}>{busy?'Verificando…':'Abrir propuesta'}</button>}
 {authRequired&&<Link href="/login" className="btn">Iniciar sesión</Link>}
 {error&&<p role="alert">{error}</p>}</section></LocalizedClient>;
 return <LocalizedClient><div style={{display:'grid',gap:16,maxWidth:800,margin:'auto'}}>
 <section className="card"><span className="pill">CONTRATACIÓN PERSONALIZADA</span><h2>{offer.companyName}</h2>
 <p>{offer.seats} licencias · {money(offer.monthlySeatCents)} MXN por colaborador al mes, más IVA.</p>
 <p className="muted">Vigencia: {new Date(offer.expiresAt).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'})}</p>
 <h3>Core</h3><ul>{offer.coreModules.map(k=><li key={k}>{label(k)}</li>)}</ul>
 <h3>Módulos adicionales</h3>{offer.extraModules.length?<ul>{offer.extraModules.map(k=><li key={k}>{label(k)}</li>)}</ul>:<p>Sin extras contratados.</p>}</section>
 <section className="card"><h2>Elige tu modalidad</h2>
 <fieldset style={{border:0,padding:0,margin:0,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>
 <legend>Periodicidad de renovación</legend>
 {(['month','year'] as const).map(v=><label className="card" key={v} style={{cursor:'pointer',border:interval===v?'2px solid currentColor':undefined}}>
 <input type="radio" name="interval" checked={interval===v} onChange={()=>{setInterval(v);setTerms(false);}}/> {v==='month'?'Mensual':'Anual'}
 <h3>{money(v==='month'?offer.monthly.subtotalCents:offer.annual.subtotalCents)}</h3><p>Más IVA · sin descuento</p>
 </label>)}</fieldset>
 <p>Stripe confirma los impuestos y el importe final antes del pago. La organización se activa únicamente al verificar el pago y los derechos contratados.</p>
 <p><Link href="/terms">Términos</Link> · <Link href="/privacy">Privacidad</Link> · <Link href="/refunds">Cancelaciones</Link></p>
 <label style={{display:'block',margin:'12px 0'}}><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/> Soy mayor de edad y tengo autorización para contratar y utilizar el método de pago.</label>
 <label style={{display:'block',margin:'12px 0'}}><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)}/> Acepto los términos versión {PUBLIC_TERMS_VERSION} y la renovación automática {interval==='month'?'mensual':'anual'} hasta cancelar.</label>
 <button className="btn" disabled={!paymentsReleased||!terms||!authorized||busy} onClick={pay}>{busy?'Preparando…':'Continuar al pago seguro'}</button>
 {!paymentsReleased&&<p role="status">La contratación en línea todavía no está habilitada. Esta propuesta no genera cobros.</p>}
 {error&&<p role="alert">{error}</p>}</section></div></LocalizedClient>;
}
