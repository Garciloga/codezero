'use client';
import LocalizedContent from '../../components/localization/client';
import {useLanguage} from '../../components/localization/provider';
import {useCallback,useEffect,useRef,useState} from 'react';

type Grant={purpose?:'first_purchase'|'add_seats'|'plan_upgrade';id:string;scope:'user'|'team';target_user_id:string|null;organization_id:string|null;plan_name:'starter'|'pro';percent_off:number;active:boolean;starts_at:string;expires_at:string|null;redemptions:number;max_redemptions:number|null};
const percentOptions=Array.from({length:16},(_,i)=>(i+1)*5);
const errorDescription=(code:string)=>({
 DISCOUNT_SAVE_FAILED:'No se pudo guardar. Revisa el destinatario, el estado del esquema y que no exista un conflicto de solicitud.',
 COUPON_MISMATCH:'El cupón no coincide con el porcentaje o no es válido para una sola factura.',
 COUPON_VERIFICATION_FAILED:'No se pudo verificar o generar el cupón de Stripe.',
 STRIPE_TEST_KEY_REQUIRED:'Falta configurar la clave privada de Stripe correspondiente al entorno.',
 STRIPE_TEST_PRICE_UNCONFIGURED:'Falta configurar el precio de Stripe correspondiente al plan.',
 PLAN_PRICE_MISMATCH:'El precio de prueba ya no coincide con el precio comercial del plan. Requiere revisión.',
 INVALID_GRANT:'Revisa el ID, la fecha, el cupón y el porcentaje.',
 DISCOUNT_GRANTS_UNAVAILABLE:'No se puede consultar el registro privado de descuentos.',
 REVOKE_REQUIRES_REVIEW:'No fue posible confirmar la revocación.',
} as Record<string,string>)[code]??('Operación no completada: '+code);

const localToIso=(v:string)=>v?new Date(v).toISOString():null;
export default function DiscountEditor({mode,canCreate,liveCheckoutEnabled}:{mode:'test'|'live';canCreate:boolean;liveCheckoutEnabled:boolean}){
 const {t,locale}=useLanguage();
 const timestamp=(s:string)=>new Date(s).toLocaleString(locale==='es'?'es-MX':locale);
 const [grants,setGrants]=useState<Grant[]>([]);
 const [state,setState]=useState<'loading'|'ready'|'saving'>('loading');
 const [error,setError]=useState('');
 const [scope,setScope]=useState<'user'|'team'>('user');
 const [plan,setPlan]=useState<'starter'|'pro'>('starter');
 const [percent,setPercent]=useState(10);
 const [purpose,setPurpose]=useState<'first_purchase'|'add_seats'|'plan_upgrade'>('first_purchase');
 const [target,setTarget]=useState('');
 const [coupon,setCoupon]=useState('');
 const [start,setStart]=useState('');
 const [end,setEnd]=useState('');
 const [max,setMax]=useState('1');
 const requestId=useRef<string|null>(null);
 const load=useCallback(async ()=>{
  try{
   const res=await fetch('/api/admin/p0-discounts',{credentials:'same-origin',cache:'no-store'});
   const result=await res.json();
   if(!res.ok)throw Error(result.error??'READ_FAILED');
   setGrants(result.grants??[]);setError('');
  }catch(e){setError(errorDescription(e instanceof Error?e.message:'READ_FAILED'));}
  finally{setState('ready');}
 },[]);
 useEffect(()=>{void load();},[load]);
 async function send(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');setState('saving');
  try{
   if(!requestId.current)requestId.current=crypto.randomUUID();
   const startsAt=localToIso(start),expiresAt=localToIso(end);
   if(!startsAt)throw Error('INVALID_GRANT');
   const res=await fetch('/api/admin/p0-discounts',{
    method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'create',requestId:requestId.current,scope,plan,purpose,percentOff:percent,
      ...(scope==='user'?{userId:target.trim()}:{organizationId:target.trim()}),
      ...(mode==='test'?{couponId:coupon.trim()}:{}),startsAt,expiresAt,maxRedemptions:max===''?null:Number(max)})
   });
   const result=await res.json();
   if(!res.ok)throw Error(result.error??'DISCOUNT_SAVE_FAILED');
   requestId.current=null;setTarget('');setCoupon('');await load();
  }catch(e){setError(errorDescription(e instanceof Error?e.message:'DISCOUNT_SAVE_FAILED'));}
  finally{setState('ready');}
 }
 async function revoke(id:string){
  if(!window.confirm(t('¿Revocar este descuento? No cambia facturas ni compras ya confirmadas.')))return;
  setState('saving');setError('');
  try{
   const res=await fetch('/api/admin/p0-discounts',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'revoke',grantId:id})});
   const result=await res.json();if(!res.ok||!result.revoked)throw Error(result.error??'REVOKE_REQUIRES_REVIEW');
   await load();
  }catch(e){setError(errorDescription(e instanceof Error?e.message:'REVOKE_REQUIRES_REVIEW'));}
  finally{setState('ready');}
 }
 return <LocalizedContent>
  <section className="card"><h2>Nueva autorización</h2>
   {!canCreate&&<p role="status">La emisión de nuevas autorizaciones está deshabilitada en este entorno. El historial sigue disponible.</p>}
   {mode==='live'&&<p className="muted">Al guardar se crea automáticamente un cupón restringido a este plan y a la primera factura en Stripe Live. Eso no genera un cobro ni activa la aplicación automática en Checkout.</p>}
   <form onSubmit={send} style={{display:'grid',gap:14}}>
    <div className="grid grid2">
     <label>Uso autorizado<select value={purpose} onChange={e=>{const value=e.target.value as typeof purpose;setPurpose(value);if(value==='plan_upgrade')setPlan('pro');requestId.current=null}}><option value="first_purchase">Contratación inicial</option><option value="add_seats">Agregar empleados</option><option value="plan_upgrade">Cambio a plan superior</option></select></label>
     <label>Alcance<select value={scope} onChange={e=>{setScope(e.target.value as 'user'|'team');requestId.current=null}}><option value="user">Usuario individual</option><option value="team">Empresa / equipo</option></select></label>
     <label>Plan<select value={plan} onChange={e=>{setPlan(e.target.value as 'starter'|'pro');requestId.current=null}}><option value="starter" disabled={purpose==='plan_upgrade'}>Starter</option><option value="pro">Pro</option></select></label>
     <label>Descuento<select value={percent} onChange={e=>{setPercent(Number(e.target.value));requestId.current=null}}>{percentOptions.map(p=><option key={p} value={p}>{p}%</option>)}</select></label>
     <label>{scope==='user'?'ID UUID del usuario':'ID UUID de la organización'}<input required value={target} onChange={e=>{setTarget(e.target.value);requestId.current=null}} placeholder="UUID verificado" /></label>
     {mode==='test'&&<label>ID de cupón Stripe Test (una factura)<input required value={coupon} onChange={e=>{setCoupon(e.target.value);requestId.current=null}} /></label>}
     <label>Inicio de vigencia<input required type="datetime-local" value={start} onChange={e=>{setStart(e.target.value);requestId.current=null}} /></label>
     <label>Final de vigencia (opcional)<input type="datetime-local" value={end} onChange={e=>{setEnd(e.target.value);requestId.current=null}} /></label>
     <label>Límite de redenciones (vacío = sin límite)<input type="number" min="1" max="10000" value={max} onChange={e=>{setMax(e.target.value);requestId.current=null}} /></label>
    </div>
    <button className="btn" disabled={!canCreate||state!=='ready'}>{state==='saving'?'Guardando…':mode==='test'?'Crear autorización de prueba':'Autorizar descuento'}</button>
   </form>
  </section>
  {error&&<p className="card notice-error" role="alert">{error}</p>}
  <section className="card"><h2>Registro privado</h2>
   {state==='loading'?<p>Consultando descuentos…</p>:grants.length===0?<p>No hay descuentos registrados para este entorno.</p>:<div style={{display:'grid',gap:12}}>
    {grants.map(g=><article className="card" key={g.id}>
     <b>{g.percent_off}% · {g.plan_name.toUpperCase()} · {g.purpose==='add_seats'?'Ampliación de empleados':g.purpose==='plan_upgrade'?'Upgrade':'Primera contratación'} · {g.scope==='user'?'Individual':'Equipo'}</b>
     <p className="muted">Destinatario: <code>{g.target_user_id??g.organization_id}</code></p>
     <p className="muted">Válido: {timestamp(g.starts_at)} a {g.expires_at?timestamp(g.expires_at):'sin vencimiento'} · Redenciones: {g.redemptions}/{g.max_redemptions??'sin límite'}</p>
     <p>{g.active?(mode==='test'?'Activo en pruebas':liveCheckoutEnabled?'Autorizado':'Autorizado · sin aplicación automática'):'Revocado'} {g.active&&<button type="button" className="btn secondary" disabled={!canCreate||state!=='ready'} onClick={()=>void revoke(g.id)}>Revocar</button>}</p>
    </article>)}
   </div>}
  </section>
 </LocalizedContent>;
}
