import {redirect} from 'next/navigation';
import {getServerUser} from '../../../lib/supabase-server';
import {createAdminSupabase} from '../../../lib/admin';
import {getInternalAccess} from '../../../lib/internal-access';
import {financeSummary,type FinanceEntry} from '../../../lib/finance-mx';
export default async function Finance({searchParams}:{searchParams:Promise<{month?:string;created?:string}>}){
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 const access=await getInternalAccess(user.id);if(!access.permissions.has('finance.view'))redirect('/internal');
 const params=await searchParams;
 const month=params.month&&/^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)?params.month:new Date().toISOString().slice(0,7);
 const [y,m]=month.split('-').map(Number);
 const end=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const {data,error}=await createAdminSupabase().from('finance_entries')
  .select('operation_date,kind,description,amount_net,iva_rate,iva_creditable,retention_code,iva_amount,withheld_isr,withheld_iva,status')
  .gte('operation_date',month+'-01').lt('operation_date',end).order('operation_date',{ascending:false}).limit(501);
 if(error)throw new Error('FINANCE_UNAVAILABLE');
 const limited=(data??[]).length>500,entries=(data??[]).slice(0,500) as FinanceEntry[],t=financeSummary(entries);
 const mxn=(n:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
 const metrics=[['Ingresos antes de IVA',t.revenue],['Gastos antes de IVA',t.costs],['Margen simple',t.margin],['IVA trasladado',t.ivaTransferred],['IVA acreditable potencial',t.ivaCreditableCandidate],['IVA diferencia indicativa',t.ivaBalanceIndicative],['ISR anual hipotético: 30% del margen',t.estimatedCorporateAnnualIsrOnSimplifiedMargin],['ISR retenido a proveedores',t.isrWithheldForSuppliers],['IVA retenido a proveedores',t.ivaWithheldForSuppliers],['Cobros brutos',t.grossReceipts],['Gastos desembolsados',t.cashExpenses]] as const;
 return <main className="wrap">
 <div className="nav"><div><span className="pill">Finanzas · México</span><h1>Panel financiero</h1><p className="muted">Registro manual y estimaciones indicativas. Sin conexión Stripe, CFDI, bancos ni SAT.</p></div><a className="btn secondary" href="/internal">Centro corporativo</a></div>
 <section className="card"><form method="get"><label>Periodo<input type="month" name="month" defaultValue={month}/></label><button className="btn secondary">Consultar</button></form>
 {params.created&&<p role="status">Movimiento registrado; falta conciliarlo y validar su soporte documental.</p>}
 {limited&&<p role="alert">Más de 500 operaciones; totales parciales. Falta paginación y agregación del lado del servidor.</p>}
 <p><b>No es un cálculo definitivo de impuestos.</b> El ISR del 30% solo ilustra una persona moral del régimen general sobre margen contable simplificado, no contempla coeficiente de utilidad, pérdidas fiscales, deducciones fiscales, provisionales ni diferencias contable-fiscales.</p></section>
 <div className="grid grid4">{metrics.map(([label,value])=><div className="card" key={label}><div className="muted">{label}</div><div className="stat">{mxn(value)}</div></div>)}</div>
 {access.permissions.has('finance.write')&&<section className="card"><h2>Agregar movimiento manual</h2>
 <p>Registra la base sin IVA. Para gastos, las retenciones requieren verificar régimen fiscal y tipo de servicio del proveedor. No se aplican por defecto a ventas de Garciloga.</p>
 <form action="/api/internal/finance/entries" method="post" style={{display:'grid',gap:12,maxWidth:560}}>
 <label>Fecha<input name="operation_date" type="date" required defaultValue={new Date().toISOString().slice(0,10)}/></label>
 <label>Movimiento<select name="kind"><option value="income">Ingreso</option><option value="expense">Gasto</option></select></label>
 <label>Concepto<input name="description" required minLength={3} maxLength={180}/></label>
 <label>Monto base (MXN)<input name="amount_net" type="number" step="0.01" min="0.01" max="999999999" required/></label>
 <label>IVA<select name="iva_rate"><option value="0.16">16%</option><option value="0">0% / tratamiento pendiente de verificar</option></select></label>
 <label><input type="checkbox" name="iva_creditable" value="1"/> IVA del gasto potencialmente acreditable (CFDI y requisitos comprobados)</label>
 <label>Retención sobre el pago a proveedor de servicios PF<select name="retention_code"><option value="none">No aplica</option><option value="professional_general">PF honorarios: ISR 10% + 2/3 IVA</option><option value="professional_resico">PF RESICO: ISR 1.25% + 2/3 IVA</option></select></label>
 <button className="btn">Registrar</button>
 </form></section>}
 <section className="card"><h2>Movimientos ({t.entriesCount})</h2><div style={{overflowX:'auto'}}><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th>Base</th><th>IVA</th><th>ISR retenido</th><th>IVA retenido</th></tr></thead><tbody>{entries.map((e,i)=><tr key={i}><td>{e.operation_date}</td><td>{e.kind}</td><td>{e.description}</td><td>{mxn(e.amount_net)}</td><td>{mxn(e.iva_amount)}</td><td>{mxn(e.withheld_isr)}</td><td>{mxn(e.withheld_iva)}</td></tr>)}</tbody></table></div>{!entries.length&&<p className="muted">No hay registros manuales.</p>}</section>
 <p className="muted">Base de referencia: LIVA art. 1; LISR arts. 9, 106 y 113-J; Reglamento LIVA art. 3. Requiere revisión de contador y conciliación antes de presentarse como impuesto a pagar.</p>
 </main>
}
