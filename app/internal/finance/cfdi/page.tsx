import LocalizedContent from '../../../components/localization/server';
import {randomUUID} from 'node:crypto';
import '../finops/finops.css';
import {redirect,notFound} from 'next/navigation';
import {financeEnabled,financeSession} from '../../../../lib/finance-access';
import {issuerFromEnv,REVIEW_LABELS,CFDI_USES,REGIMES} from '../../../../lib/cfdi';
import {pacConfig} from '../../../../lib/cfdi-server';
import {FinanceNav,Notice} from '../finance-nav';
import { Button, Checkbox, FileDrop, Select, TextField } from "../../../ui";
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
    <FileDrop label="XML del CFDI" name="xml" isRequired maxBytes={5 * 1024 * 1024} accept={['.xml']} />
    <Select label="Factura de proveedor que respalda (opcional)" name="finops_invoice_id" defaultValue="" options={[{ id: "", label: "Sin vincular" }, ...open.map((i) => ({ id: String(i.id), label: String(`${i.provider} · ${i.invoice_reference} · vence ${i.due_date}`) }))]} />
    <Button type="submit">Registrar y verificar</Button></form></section>}
  <section className="card"><h2>CFDI recibidos</h2><div style={{overflowX:"auto"}}><table className="wide"><thead><tr>{["Emisor",'Folio fiscal','Totales','Estado','Comprobantes y acciones'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{received.map(r=><tr key={r.id}>
   <td><span translate="no">{r.issuer_name}</span><br/><code>{r.issuer_rfc}</code><br/>{r.issued_at?.slice(0,10)}</td>
   <td><code>{r.fiscal_uuid}</code><br/>{r.cfdi_type==='I'?'Ingreso':r.cfdi_type==='E'?'Egreso':'Pago'} · {r.payment_method??'—'}</td>
   <td>Subtotal {money(r.subtotal_cents,r.currency)}<br/>IVA {money(r.transferred_tax_cents,r.currency)}{Number(r.withheld_tax_cents)>0&&<><br/>Retenciones {money(r.withheld_tax_cents,r.currency)}</>}<br/><b>Total {money(r.total_cents,r.currency)}</b></td>
   <td>{sat[r.sat_status]}{r.sat_checked_at&&<><br/><span className="muted">{r.sat_checked_at.slice(0,16).replace('T',' ')}</span></>}{r.review_reasons?.length>0&&<ul>{r.review_reasons.map((x:string)=><li key={x}>{REVIEW_LABELS[x]??x}</li>)}</ul>}{r.finops_invoice_id?<p>Vinculado a factura</p>:<p className="muted">Sin vincular</p>}</td>
   <td>{(docsBy.get(r.id)??[]).map(d=><p key={d.id}><a href={'/api/internal/finance/documents/'+d.id}>Descargar {d.original_name}</a></p>)}
    {write&&<><form method="post" action="/api/internal/finance/cfdi"><Key action="verify"/><input type="hidden" name="cfdi_id" value={r.id}/><Button variant="secondary" type="submit">Consultar SAT</Button></form>
    {!r.finops_invoice_id&&open.length>0&&<form method="post" action="/api/internal/finance/cfdi"><Key action="link"/><input type="hidden" name="cfdi_id" value={r.id}/><Select label="Vincular" name="finops_invoice_id" mark="required" options={[...open.map((i) => ({ id: String(i.id), label: String(`${i.provider} · ${i.invoice_reference}`) }))]} /><Button variant="secondary" type="submit">Vincular</Button></form>}
    <details><summary>Adjuntar PDF o comprobante</summary><form method="post" action="/api/internal/finance/documents" encType="multipart/form-data"><input type="hidden" name="request_key" value={randomUUID()}/><input type="hidden" name="target_type" value="cfdi"/><input type="hidden" name="target_id" value={r.id}/><FileDrop label="Comprobante" name="file" isRequired maxBytes={5 * 1024 * 1024} accept={['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.xml']} /><Button variant="secondary" type="submit">Subir</Button></form></details></>}</td></tr>)}</tbody></table></div>{!received.length&&<p className="gds-empty-inline">No hay CFDI recibidos.</p>}</section>
  <section className="card"><h2>CFDI emitidos</h2><p>Un borrador no es un comprobante fiscal. Solo se considera emitido cuando el PAC lo timbra y SAT lo reporta vigente. El timbrado se activa con credenciales del PAC y <code>GARCILOGA_CFDI_STAMPING=1</code>.</p>
   <div style={{overflowX:'auto'}}><table><thead><tr>{['Receptor','Total','Estado','Acción'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{issued.map(r=><tr key={r.id}><td><span translate="no">{r.receiver_name}</span><br/><code>{r.receiver_rfc}</code><br/><span translate="no">{r.source_reference}</span></td><td>{money(r.total_cents)}</td><td>{stamp[r.stamp_status]}{r.fiscal_uuid&&<><br/><code>{r.fiscal_uuid}</code><br/>{sat[r.sat_status]}</>}{r.pac_last_error&&<p role="alert">{r.pac_last_error.startsWith('UNCERTAIN')?'Resultado incierto: revisa el portal del PAC antes de reintentar.':r.pac_last_error}</p>}</td>
    <td>{write&&pac&&issuer&&['draft','failed'].includes(r.stamp_status)&&<form method="post" action="/api/internal/finance/cfdi"><Key action="stamp"/><input type="hidden" name="cfdi_id" value={r.id}/>{r.pac_last_error?.startsWith('UNCERTAIN')&&<Checkbox name="verified_not_stamped" value="1" isRequired>Verifiqué en el PAC que no se timbró.</Checkbox>}<Button type="submit">Timbrar con PAC</Button></form>}
    {write&&r.stamp_status==='stamped'&&<form method="post" action="/api/internal/finance/cfdi"><Key action="verify"/><input type="hidden" name="cfdi_id" value={r.id}/><Button variant="secondary" type="submit">Consultar SAT</Button></form>}</td></tr>)}</tbody></table></div>{!issued.length&&<p className="gds-empty-inline">No hay CFDI emitidos.</p>}</section>
  {write&&<section className="card"><h2>Nuevo borrador de CFDI de ingreso</h2>{!issuer?<p role="alert">Configura los datos fiscales del emisor (RFC, razón social, régimen y código postal) para preparar borradores.</p>:
   <form method="post" action="/api/internal/finance/cfdi"><Key action="draft"/>
    <TextField label="RFC del receptor" name="receiver_rfc" maxLength={13} minLength={12} isRequired />
    <TextField label="Nombre o razón social (como en su constancia)" name="receiver_name" maxLength={300} isRequired />
    <Select label="Régimen fiscal del receptor" name="receiver_regime" mark="required" options={[...[...REGIMES].map((r) => ({ id: String(r), label: r }))]} />
    <TextField label="Código postal fiscal del receptor" name="receiver_zip" inputMode="numeric" isRequired />
    <Select label="Uso CFDI" name="cfdi_use" defaultValue="G03" options={[...[...CFDI_USES].map((u) => ({ id: String(u), label: u }))]} />
    <Select label="Método de pago" name="payment_method" options={[{ id: "PUE", label: "PUE · una sola exhibición" }, { id: "PPD", label: "PPD · parcialidades o diferido" }]} />
    <Select label="Forma de pago (PPD usa 99)" name="payment_form" defaultValue="04" options={[{ id: "03", label: "03 · Transferencia" }, { id: "04", label: "04 · Tarjeta de crédito" }, { id: "28", label: "28 · Tarjeta de débito" }, { id: "99", label: "99 · Por definir" }]} />
    <TextField label="Serie (opcional)" name="series" maxLength={25} />
    <TextField label="Referencia de origen (p. ej. factura Stripe in_…)" name="source_reference" maxLength={200} />
    <TextField label="Clave de producto o servicio SAT (8 dígitos, validar con contador)" name="product_code" inputMode="numeric" isRequired />
    <TextField label="Descripción" name="description" maxLength={1000} minLength={3} isRequired />
    <TextField label="Cantidad" name="quantity" defaultValue="1" isRequired inputMode="numeric" />
    <TextField label="Precio unitario antes de IVA (MXN)" name="unit_price" isRequired inputMode="decimal" />
    <Select label="IVA" name="iva_rate" defaultValue="0.16" options={[{ id: "0.16", label: "16%" }, { id: "0", label: "0%" }]} />
    <Checkbox name="confirmed" value="1" isRequired>Verifiqué los datos fiscales del receptor contra su constancia.</Checkbox>
    <Button type="submit">Guardar borrador</Button></form>}</section>}
 </main></LocalizedContent>;
}
