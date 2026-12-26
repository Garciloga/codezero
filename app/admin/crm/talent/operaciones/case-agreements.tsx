type Agreement={id:string;version:number;position_title:string;fee_cents:number;currency:string;fee_model:string;terms:string;status:string;proposed_at:string;resolved_at:string|null};
import { Button, TextArea } from "../../../../ui";
type Props={requestId:string;positionTitle:string;currency:string;feeCents:number;feeModel:string;canWork:boolean;agreements:Agreement[]};
const formStyle={display:'grid',gap:10} as const;
export default function CaseAgreements({requestId,positionTitle,currency,feeCents,feeModel,canWork,agreements}:Props){
 const latest=agreements[0];
 const formatted=new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(feeCents/100);
 return <section className="card" style={formStyle}>
  <h2>Contrato del servicio de headhunting</h2>
  <p>Redacta una versión privada de los términos del servicio. El representante empresarial debe aceptarla expresamente antes de que se emita una factura de Stripe. Las versiones y decisiones quedan auditadas; esto no sustituye una firma electrónica certificada ni la revisión legal o fiscal.</p>
  <p><strong>{positionTitle}</strong> · Honorarios pactados: {formatted} antes de impuestos · Modelo {feeModel}.</p>
  {canWork&&(!latest||latest.status==='declined')&&<form action="/api/admin/crm/talent/operations" method="post" style={formStyle}>
   <input type="hidden" name="action" value="agreement_propose"/><input type="hidden" name="requestId" value={requestId}/>
   <p>Versión propuesta: <strong>{(latest?.version??0)+1}</strong>. Incluye alcance, entregables, criterios de evaluación, anticipo, hitos, éxito, impuestos, plazos, garantías, reemplazo, cancelación y privacidad. No agregues promesas que no estés dispuesto a cumplir.</p>
   <TextArea label="Condiciones completas del contrato" name="terms" maxLength={8000} minLength={30} placeholder="Describe con precisión el alcance del servicio, pagos, garantías y responsabilidades de ambas partes." isRequired rows={12} />
   <Button type="submit">Presentar condiciones a la empresa</Button>
  </form>}
  {latest?.status==='proposed'&&<p>La versión {latest.version} espera la aceptación o rechazo del representante de la empresa. No es posible sustituir silenciosamente sus términos.</p>}
  {latest?.status==='accepted'&&<p><strong>Contrato aceptado:</strong> versión {latest.version}. Se habilita el paso de facturación sujeto a las configuraciones de Stripe y obligaciones fiscales.</p>}
  {agreements.length>0&&<div style={formStyle}>{agreements.map(a=><article key={a.id} style={{padding:14,border:'1px solid var(--border, #a6b8ad)',borderRadius:12}}>
   <strong>Versión {a.version} · {a.status}</strong> · <small>{new Date(a.proposed_at).toLocaleDateString('es-MX')}</small>
   <p style={{whiteSpace:'pre-wrap'}}>{a.terms}</p>
   {a.resolved_at&&<p>Respuesta del cliente: {new Date(a.resolved_at).toLocaleString('es-MX')}</p>}
  </article>)}</div>}
 </section>;
}
