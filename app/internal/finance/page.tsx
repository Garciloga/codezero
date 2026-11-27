import LocalizedContent from '../../components/localization/server';
import {randomUUID} from 'node:crypto';
import {financeEnabled,financeSession} from '../../../lib/finance-access';
import {notFound} from 'next/navigation';
import {redirect} from 'next/navigation';
import {createAdminSupabase} from '../../../lib/admin';
import {financeSummary,type FinanceEntry} from '../../../lib/finance-mx';
import {localeContext} from '../../../lib/localization/server';
import {internalCopy} from '../../../lib/localization/internal';
import {FinanceNav} from './finance-nav';
import { Button, FileDrop, Checkbox, DatePicker, Select, TextField } from "../../ui";
export default async function Finance({searchParams}:{searchParams:Promise<{month?:string;created?:string;receipt?:string;receipt_error?:string;receipt_ref?:string;receipt_id?:string;error?:string;saved?:string}>}){
 if(!financeEnabled())notFound();
 const session=await financeSession();if(!session)redirect('/login');const {access}=session;if(!access.permissions.has('finance.view'))redirect('/internal');
 const locale=(await localeContext()).locale;
 const t=internalCopy(locale),params=await searchParams;
 const month=params.month&&/^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)?params.month:new Date().toISOString().slice(0,7);
 const [y,m]=month.split('-').map(Number);
 const end=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const {data,error}=await createAdminSupabase().from('finance_entries')
 .select('id,operation_date,kind,description,amount_net,iva_rate,iva_creditable,retention_code,iva_amount,withheld_isr,withheld_iva,status')
 .gte('operation_date',month+'-01').lt('operation_date',end).order('operation_date',{ascending:false}).limit(501);
 if(error)throw new Error('FINANCE_UNAVAILABLE');
 const limited=(data??[]).length>500,entries=(data??[]).slice(0,500) as (FinanceEntry&{id:string})[],s=financeSummary(entries);
 const entryIds=entries.map(e=>e.id);
 const documents=entryIds.length?await createAdminSupabase().from('finance_documents')
  .select('id,target_id,original_name').eq('target_type','finance_entry').in('target_id',entryIds)
  .is('voided_at',null).limit(1001):null;
 if(documents?.error)throw new Error('FINANCE_DOCUMENTS_UNAVAILABLE');
 const docsByEntry=new Map<string,{id:string;original_name:string}[]>();
 for(const d of documents?.data??[])docsByEntry.set(d.target_id,[...(docsByEntry.get(d.target_id)??[]),d]);
 const mxn=(n:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
 const metrics=[
 [t.mRevenue,s.revenue],[t.mExpenses,s.costs],[t.mMargin,s.margin],[t.mIVASales,s.ivaTransferred],
 [t.mIVACredit,s.ivaCreditableCandidate],[t.mIVABalance,s.ivaBalanceIndicative],
 // No mostrar tasa de ISR de personas morales en la vista general: el régimen del titular requiere dictamen.
 [t.mISRWithheld,s.isrWithheldForSuppliers],
 [t.mIVAWithheld,s.ivaWithheldForSuppliers],[t.mReceipts,s.grossReceipts],[t.mCashExpenses,s.cashExpenses]
 ] as const;
 return <LocalizedContent><main className="wrap finops-page finance-page"><FinanceNav current="ledger"/>
 <div className="nav"><div><header className="gx-heading"><p className="gx-eyebrow">{t.financeBadge}</p><h1>{t.financeTitle}</h1></header><p className="muted">{t.financeIntro}</p></div><a className="btn secondary" href="/admin">{t.center}</a></div>
 <section className="card"><form method="get"><label>{t.period}<input type="month" name="month" defaultValue={month}/></label><Button variant="secondary" type="submit">{t.query}</Button></form>
 {params.created&&<p role="status">{t.saved}</p>}{params.saved==='document'&&<p role="status">Comprobante privado adjuntado al movimiento.</p>}
 {params.receipt==='verified'&&<p role="status">Factura y gasto verificados en el libro y sus comprobantes. {params.receipt_id&&<a href={'#entry-'+params.receipt_id}>Ver movimiento registrado</a>}</p>}
 {params.receipt==='check'&&<p role="alert">El registro fue procesado, pero no se pudo verificar de inmediato la asociación entre la factura y el movimiento. No lo registres otra vez: revisa el libro o solicita una revisión. {params.receipt_ref&&<>Referencia: <code>{params.receipt_ref}</code>.</>}</p>}
 {params.error&&<p role="alert">{({INVALID_ORIGIN:'Solicitud bloqueada por origen no válido.',FORBIDDEN:'No tienes permisos para adjuntar la factura.',RATE_LIMITED:'Se alcanzó el límite de intentos de carga.',INVALID_FORM:'No se pudo leer el formulario de la factura.',INVALID_FILE:'El archivo no es válido o supera 5 MB.',UNSUPPORTED_DOCUMENT:'Formato de factura no admitido.',REGISTER_REJECTED:'No se pudo asociar el comprobante al gasto. No se ha guardado.',UPLOAD_FAILED:'La factura no pudo almacenarse. No se ha guardado.',DOCUMENTS_UNAVAILABLE:'No se puede consultar el registro de comprobantes.',CHECKSUM_MISMATCH:'El archivo no superó la verificación de integridad.'} as Record<string,string>)[params.error]??'No se pudo adjuntar el documento. No se guardó.'}</p>}
 {params.receipt_ref&&params.receipt_error&&<p role="status">Referencia para soporte: <code>{params.receipt_ref}</code>. El gasto y la factura no se registraron.</p>}
 {params.receipt_error&&<p role="alert">{({
  RATE_LIMITED:'Demasiados intentos. Vuelve a intentarlo más tarde.',
  INVALID_CFDI:'No se pudo interpretar el CFDI XML. Revisa que sea una factura timbrada 4.0 válida.',
  INVALID_FORM:'Verifica los campos, la confirmación y el archivo.',
  UNSUPPORTED_DOCUMENT:'Formato no admitido. Usa PDF, CFDI XML, PNG, JPG o WebP de hasta 5 MB.',
  AMOUNT_REQUIRED:'Para PDF e imágenes debes indicar el importe base.',
  INVALID_AMOUNT:'Importe inválido. Ingresa la base antes de IVA en MXN.',
  CFDI_REVIEW_REQUIRED:'El CFDI necesita revisión (retenciones, descuentos, moneda, impuestos o datos fiscales). No se registró el gasto.',
  CFDI_TOTAL_MISMATCH:'El importe indicado no coincide con el subtotal del CFDI.',
  DUPLICATE_DOCUMENT:'Esta factura ya está registrada como gasto o cuenta por pagar.',
  UPLOAD_FAILED:'No se pudo almacenar o verificar la factura. No se registró el gasto.',
  RECORD_REJECTED:'No se pudo guardar la factura y el gasto. Verifica la migración y vuelve a intentar.'
 } as Record<string,string>)[params.receipt_error]??'No se pudo registrar la factura.'}</p>}
 {limited&&<p role="alert">{t.partial}</p>}
 <p><b>{t.taxCaution}</b></p></section>
 <div className="grid grid4">{metrics.map(([label,value])=><div className="card" key={label}><div className="muted">{label}</div><div className="stat">{mxn(value)}</div></div>)}</div>
 {access.permissions.has('finance.write')&&<section className="card">
 <h2>Registrar gasto con factura</h2>
 <p>Adjunta la factura y registra el gasto en MXN en una sola operación. El archivo se mantiene privado. Para XML CFDI simple, el subtotal puede leerse automáticamente; para PDF o imagen debes indicarlo. Usa esta opción para gastos confirmados que no se hayan registrado previamente en FinOps.</p>
 <form action="/api/internal/finance/entries/with-document" method="post" encType="multipart/form-data" style={{display:'grid',gap:12,maxWidth:560}}>
 <input type="hidden" name="request_key" value={randomUUID()}/>
 <FileDrop label="Factura (PDF, CFDI XML o imagen)" name="file" isRequired maxBytes={5 * 1024 * 1024} accept={['.pdf', '.xml', '.png', '.jpg', '.jpeg', '.webp']} />
 <DatePicker label="Fecha del gasto" name="operation_date" defaultValue={new Date().toISOString().slice(0,10)} mark="required" />
 <TextField label="Proveedor / concepto" name="description" maxLength={180} minLength={3} isRequired />
 <TextField label="Base antes de IVA en MXN (opcional con CFDI XML)" name="amount_net" inputMode="decimal" />
 <Select label="IVA según comprobante" name="iva_rate" options={[{ id: "0.16", label: "16%" }, { id: "0", label: "0%" }]} />
 <Checkbox name="iva_creditable" value="1">IVA acreditable (solo si fue verificado)</Checkbox>
 <Checkbox name="confirmed" value="1" isRequired>Confirmo que es un gasto realizado y que no está contabilizado en otra sección.</Checkbox>
 <Button type="submit">Adjuntar factura y registrar gasto</Button>
 </form>
 <p className="muted">Las facturas pendientes de pago se registran como cuentas por pagar en «Gastos y renovaciones». Adjuntarlas aquí contabiliza el gasto; no efectúa pagos.</p>
 </section>}
 {access.permissions.has('finance.write')&&<section className="card"><h2>{t.addEntry}</h2><p>{t.entryIntro}</p>
 <form action="/api/internal/finance/entries" method="post" style={{display:'grid',gap:12,maxWidth:560}}>
 <input type="hidden" name="request_key" value={randomUUID()}/><DatePicker label={t.date} name="operation_date" defaultValue={new Date().toISOString().slice(0,10)} mark="required" />
 <label>{t.movement}<select name="kind"><option value="income">{t.income}</option><option value="expense">{t.expense}</option></select></label>
 <TextField label={t.concept} name="description" maxLength={180} minLength={3} isRequired />
 <TextField label={t.baseMXN} name="amount_net" isRequired inputMode="decimal" />
 <label>{t.vat}<select name="iva_rate"><option value="0.16">16%</option><option value="0">{t.vatZero}</option></select></label>
 <Checkbox name="iva_creditable" value="1">{t.credit}</Checkbox>
 <label>{t.retention}<select name="retention_code"><option value="none">{t.none}</option><option value="professional_general">{t.generalRet}</option><option value="professional_resico">{t.resicoRet}</option></select></label>
 <Button type="submit">{t.register}</Button></form></section>}
 <section className="card"><h2>{t.entries} ({s.entriesCount})</h2><div style={{overflowX:'auto'}}><table className="finance-ledger"><thead><tr><th scope="col">{t.date}</th><th scope="col">{t.type}</th><th scope="col">{t.concept}</th><th scope="col">{t.base}</th><th scope="col">{t.vat}</th><th scope="col">{t.isrWithheld}</th><th scope="col">{t.ivaWithheld}</th></tr></thead><tbody>{entries.map((e,i)=><tr id={'entry-'+e.id} key={e.id}><td data-label={t.date}>{e.operation_date}</td><td data-label={t.type}>{e.kind==='income'?t.income:t.expense}</td><td data-label={t.concept}><span translate="no">{e.description}</span>
 {(docsByEntry.get(e.id)??[]).map(d=><p key={d.id}><a href={'/api/internal/finance/documents/'+d.id}>Ver factura: <span translate="no">{d.original_name}</span></a></p>)}
 {access.permissions.has('finance.write')&&<details><summary>Adjuntar factura a este movimiento</summary>
 <form method="post" action="/api/internal/finance/documents" encType="multipart/form-data">
 <input type="hidden" name="request_key" value={randomUUID()}/><input type="hidden" name="target_type" value="finance_entry"/><input type="hidden" name="target_id" value={e.id}/>
 <FileDrop label="Comprobante" name="file" isRequired maxBytes={5 * 1024 * 1024} accept={['.pdf', '.xml', '.png', '.jpg', '.jpeg', '.webp']} />
 <Button variant="secondary" type="submit">Adjuntar</Button></form></details>}</td><td data-label={t.base}>{mxn(e.amount_net)}</td><td data-label={t.vat}>{mxn(e.iva_amount)}</td><td data-label={t.isrWithheld}>{mxn(e.withheld_isr)}</td><td data-label={t.ivaWithheld}>{mxn(e.withheld_iva)}</td></tr>)}</tbody></table></div>{!entries.length&&<p className="muted">{t.noEntries}</p>}</section>
 <p className="muted">{t.taxSource}</p></main></LocalizedContent>;
}
