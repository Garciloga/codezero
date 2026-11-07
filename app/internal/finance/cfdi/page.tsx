import LocalizedContent from '../../../components/localization/server';
import {randomUUID} from 'node:crypto';
import '../finops/finops.css';
import {redirect,notFound} from 'next/navigation';
import {financeEnabled,financeSession} from '../../../../lib/finance-access';
import {issuerFromEnv,REVIEW_LABELS,CFDI_USES,REGIMES} from '../../../../lib/cfdi';
import {pacConfig} from '../../../../lib/cfdi-server';
import {FinanceNav,Notice} from '../finance-nav';
export const dynamic='force-dynamic';
const money=(c:number|string,currency='MXN')=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(Number(c)/100);
const sat={unverified:'Sin verificar',vigente:'Vigente en SAT',cancelado:'Cancelado en SAT',no_encontrado:'No encontrado en SAT',error:'SAT no respondió'} as Record<string,string>;
const stamp={draft:'Borrador sin timbrar',stamping:'Timbrando…',stamped:'Timbrado',failed:'Timbrado fallido',cancel_requested:'Cancelación solicitada',cancelled:'Cancelado'} as Record<string,string>;
const Key=({action}:{action:string})=><><input type="hidden" name="action" value={action}/><input type="hidden" name="request_key" value={randomUUID()}/></>;
export default async function Cfdi({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 if(!financeEnabled())notFound();const s=await financeSession();if(!s)redirect('/login');const params=await searchParams;
 const [cfdi,invoices,docs]=await Promise.all([
  s.admin.from('finance_cfdi').select('*').order('created_at',{ascending:false}).limit(201),
  s.admin.from('finops_invoices').select('id,provider,invoice_reference,due_date').order('created_at',{ascending:false}).limit(200),
  s.admin.from('finance_documents').select('id,target_id,original_name,kind').eq('target_type','cfdi').is('voided_at',null).limit(1000)]);
 if(cfdi.error||invoices.error||docs.error)throw Error('CFDI_UNAVAILABLE');
 const rows=(cfdi.data??[]).slice(0,200),received=rows.filter(r=>r.direction==='received'),issued=rows.filter(r=>r.direction==='issued');
 const linked=new Set(received.map(r=>r.finops_invoice_id).filter(Boolean)),open=(invoices.data??[]).filter(i=>!linked.has(i.id));
 const docsBy=new Map<string,{id:string;original_name:string}[]>();for(const d of docs.data??[])docsBy.set(d.target_id,[...(docsBy.get(d.target_id)??[]),d]);
 const issuer=issuerFromEnv(),pac=pacConfig(),write=s.access.permissions.has('finance.write');
 const review=received.filter(r=>r.requires_review||['cancelado','no_encontrado'].includes(r.sat_status)).length;
 return <LocalizedContent><main className="wrap finops-page"><FinanceNav current="cfdi"/>
  <div><header className="gx-heading"><p className="gx-eyebrow">Administración de Garciloga · Finanzas</p><h1>CFDI y comprobantes</h1></header><p>Recibe CFDI de proveedores, verifica su estado ante SAT, vincúlalos con facturas y guarda comprobantes privados.</p></div>
  <Notice params={params}/>
  <section className="grid grid3">{[['CFDI recibidos',received.length],['Requieren revisión',review],['Facturas sin CFDI',open.length],['CFDI emitidos (borrador/timbrado)',issued.length],['Emisor configurado',issuer?`${issuer.rfc} · régimen ${issuer.regime}`:'No configurado'],['PAC',pac?`Facturama · ${pac.base.includes('sandbox')?'sandbox':'producción'}`:'Timbrado apagado']].map(([l,v])=><article className="card" key={String(l)}><p className="muted">{l}</p><strong className="stat">{v}</strong></article>)}</section>
  {write&&<section className="card"><h2>Registrar CFDI recibido</h2><p>Sube el XML timbrado. Se valida la versión 4.0, el folio fiscal, los RFC y que el total cuadre. El XML queda como comprobante privado y se consulta su estado en SAT.</p>
   <form method="post" action="/api/internal/finance/cfdi" encType="multipart/form-data"><Key action="receive"/>
    <label>XML del CFDI<input type="file" name="xml" accept=".xml,application/xml,text/xml" required/></label>
    <label>Factura de proveedor que respalda (opcional)<select name="finops_invoice_id" defaultValue=""><option value="">Sin vincular</option>{open.map(i=><option key={i.id} value={i.id}>{i.provider} · {i.invoice_reference} · vence {i.due_date}</option>)}</select></label>
    <button className="btn">Registrar y verificar</button></form></section>}
  <section className="card"><h2>CFDI recibidos</h2><div style={{overflowX:"auto"}}><table className="wide"><thead><tr>{["Emisor",'Folio fiscal','Totales','Estado','Comprobantes y acciones'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{received.map(r=><tr key={r.id}>
   <td><span translate="no">{r.issuer_name}</span><br/><code>{r.issuer_rfc}</code><br/>{r.issued_at?.slice(0,10)}</td>
   <td><code>{r.fiscal_uuid}</code><br/>{r.cfdi_type==='I'?'Ingreso':r.cfdi_type==='E'?'Egreso':'Pago'} · {r.payment_method??'—'}</td>
   <td>Subtotal {money(r.subtotal_cents,r.currency)}<br/>IVA {money(r.transferred_tax_cents,r.currency)}{Number(r.withheld_tax_cents)>0&&<><br/>Retenciones {money(r.withheld_tax_cents,r.currency)}</>}<br/><b>Total {money(r.total_cents,r.currency)}</b></td>
   <td>{sat[r.sat_status]}{r.sat_checked_at&&<><br/><span className="muted">{r.sat_checked_at.slice(0,16).replace('T',' ')}</span></>}{r.review_reasons?.length>0&&<ul>{r.review_reasons.map((x:string)=><li key={x}>{REVIEW_LABELS[x]??x}</li>)}</ul>}{r.finops_invoice_id?<p>Vinculado a factura</p>:<p className="muted">Sin vincular</p>}</td>
   <td>{(docsBy.get(r.id)??[]).map(d=><p key={d.id}><a href={'/api/internal/finance/documents/'+d.id}>Descargar {d.original_name}</a></p>)}
    {write&&<><form method="post" action="/api/internal/finance/cfdi"><Key action="verify"/><input type="hidden" name="cfdi_id" value={r.id}/><button className="btn secondary">Consultar SAT</button></form>
    {!r.finops_invoice_id&&open.length>0&&<form method="post" action="/api/internal/finance/cfdi"><Key action="link"/><input type="hidden" name="cfdi_id" value={r.id}/><label>Vincular<select name="finops_invoice_id" required>{open.map(i=><option key={i.id} value={i.id}>{i.provider} · {i.invoice_reference}</option>)}</select></label><button className="btn secondary">Vincular</button></form>}
    <details><summary>Adjuntar PDF o comprobante</summary><form method="post" action="/api/internal/finance/documents" encType="multipart/form-data"><input type="hidden" name="request_key" value={randomUUID()}/><input type="hidden" name="target_type" value="cfdi"/><input type="hidden" name="target_id" value={r.id}/><input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.xml" required/><button className="btn secondary">Subir</button></form></details></>}</td></tr>)}</tbody></table></div>{!received.length&&<p className="gds-empty-inline">No hay CFDI recibidos.</p>}</section>
  <section className="card"><h2>CFDI emitidos</h2><p>Un borrador no es un comprobante fiscal. Solo se considera emitido cuando el PAC lo timbra y SAT lo reporta vigente. El timbrado se activa con credenciales del PAC y <code>GARCILOGA_CFDI_STAMPING=1</code>.</p>
   <div style={{overflowX:'auto'}}><table><thead><tr>{['Receptor','Total','Estado','Acción'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{issued.map(r=><tr key={r.id}><td><span translate="no">{r.receiver_name}</span><br/><code>{r.receiver_rfc}</code><br/><span translate="no">{r.source_reference}</span></td><td>{money(r.total_cents)}</td><td>{stamp[r.stamp_status]}{r.fiscal_uuid&&<><br/><code>{r.fiscal_uuid}</code><br/>{sat[r.sat_status]}</>}{r.pac_last_error&&<p role="alert">{r.pac_last_error.startsWith('UNCERTAIN')?'Resultado incierto: revisa el portal del PAC antes de reintentar.':r.pac_last_error}</p>}</td>
    <td>{write&&pac&&issuer&&['draft','failed'].includes(r.stamp_status)&&<form method="post" action="/api/internal/finance/cfdi"><Key action="stamp"/><input type="hidden" name="cfdi_id" value={r.id}/>{r.pac_last_error?.startsWith('UNCERTAIN')&&<label><input type="checkbox" name="verified_not_stamped" value="1" required/>Verifiqué en el PAC que no se timbró.</label>}<button className="btn">Timbrar con PAC</button></form>}
    {write&&r.stamp_status==='stamped'&&<form method="post" action="/api/internal/finance/cfdi"><Key action="verify"/><input type="hidden" name="cfdi_id" value={r.id}/><button className="btn secondary">Consultar SAT</button></form>}</td></tr>)}</tbody></table></div>{!issued.length&&<p className="gds-empty-inline">No hay CFDI emitidos.</p>}</section>
  {write&&<section className="card"><h2>Nuevo borrador de CFDI de ingreso</h2>{!issuer?<p role="alert">Configura los datos fiscales del emisor (RFC, razón social, régimen y código postal) para preparar borradores.</p>:
   <form method="post" action="/api/internal/finance/cfdi"><Key action="draft"/>
    <label>RFC del receptor<input name="receiver_rfc" required minLength={12} maxLength={13} pattern="[A-ZÑ&a-zñ]{3,4}[0-9]{6}[A-Za-z0-9]{3}"/></label>
    <label>Nombre o razón social (como en su constancia)<input name="receiver_name" required maxLength={300}/></label>
    <label>Régimen fiscal del receptor<select name="receiver_regime" required>{[...REGIMES].map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Código postal fiscal del receptor<input name="receiver_zip" required pattern="[0-9]{5}" inputMode="numeric"/></label>
    <label>Uso CFDI<select name="cfdi_use" defaultValue="G03">{[...CFDI_USES].map(u=><option key={u}>{u}</option>)}</select></label>
    <label>Método de pago<select name="payment_method"><option value="PUE">PUE · una sola exhibición</option><option value="PPD">PPD · parcialidades o diferido</option></select></label>
    <label>Forma de pago (PPD usa 99)<select name="payment_form" defaultValue="04"><option value="03">03 · Transferencia</option><option value="04">04 · Tarjeta de crédito</option><option value="28">28 · Tarjeta de débito</option><option value="99">99 · Por definir</option></select></label>
    <label>Serie (opcional)<input name="series" maxLength={25} pattern="[A-Z0-9]{1,25}"/></label>
    <label>Referencia de origen (p. ej. factura Stripe in_…)<input name="source_reference" maxLength={200}/></label>
    <label>Clave de producto o servicio SAT (8 dígitos, validar con contador)<input name="product_code" required pattern="[0-9]{8}" inputMode="numeric"/></label>
    <label>Descripción<input name="description" required minLength={3} maxLength={1000}/></label>
    <label>Cantidad<input name="quantity" type="number" min="1" max="10000" step="1" defaultValue="1" required/></label>
    <label>Precio unitario antes de IVA (MXN)<input name="unit_price" type="number" min="0.01" max="99999999.99" step="0.01" required/></label>
    <label>IVA<select name="iva_rate" defaultValue="0.16"><option value="0.16">16%</option><option value="0">0%</option></select></label>
    <label><input type="checkbox" name="confirmed" value="1" required/>Verifiqué los datos fiscales del receptor contra su constancia.</label>
    <button className="btn">Guardar borrador</button></form>}</section>}
 </main></LocalizedContent>;
}
