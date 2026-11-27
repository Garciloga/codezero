import CaseNativeStudio from './case-native-studio';
import Link from 'next/link';
import { Button, DatePicker, Select, TextArea, TextField } from "../../../../ui";
type Candidate={id:string;label:string};
type Session={
 id:string;link_id:string;kind:string;title:string;instructions:string;criteria:string;
 scheduled_at:string|null;duration_minutes:number;status:string;score:number|null;
 result_summary:string|null;private_notes:string|null;evidence_id:string|null;created_at:string;
};
const style={display:'grid',gap:10} as const;
const itemStyle={padding:16,border:'1px solid var(--border, #a6b8ad)',borderRadius:14,display:'grid',gap:8} as const;
export default function CaseSessions({requestId,canWork,candidates,sessions}:{
 requestId:string;canWork:boolean;candidates:Candidate[];sessions:Session[];
}){
 const names=new Map(candidates.map(c=>[c.id,c.label]));
 return <section className="card" style={style}>
  <h2>Entrevistas, casos y roleplays desde el expediente</h2>
  <p>Programa, conduce y evalúa una sesión privada. Al cerrarla se registra automáticamente una evidencia asociada al candidato, pendiente de autorización explícita antes de compartirla con la empresa. La valoración es humana, no una decisión de contratación automática.</p>
  {canWork&&candidates.length>0&&<form action="/api/admin/crm/talent/operations" method="post" style={style}>
   <input type="hidden" name="action" value="session_create"/><input type="hidden" name="requestId" value={requestId}/>
   <Select label="Candidato autorizado" name="linkId" mark="required" options={[...candidates.map((c) => ({ id: String(c.id), label: String(c.label) }))]} />
   <Select label="Formato" name="kind" options={[{ id: "interview", label: "Entrevista estructurada" }, { id: "assessment", label: "Caso práctico / evaluación" }, { id: "roleplay", label: "Roleplay guiado" }]} />
   <TextField label="Nombre de la sesión" name="title" maxLength={180} minLength={3} placeholder="Entrevista por competencias" isRequired />
   <TextArea label="Guion y situaciones a presentar" name="instructions" maxLength={6000} minLength={15} placeholder="Preguntas, contexto y decisiones del ejercicio" isRequired rows={4} />
   <TextArea label="Criterios observables de evaluación" name="criteria" maxLength={3000} minLength={8} placeholder="Competencias, indicadores y ponderación" isRequired rows={3} />
   <DatePicker label="Fecha y hora previstas (hora CDMX)" name="scheduledAt" withTime />
   <TextField label="Duración estimada (minutos)" name="durationMinutes" defaultValue={String(45)} isRequired inputMode="numeric" />
   <Button type="submit">Preparar sesión en el expediente</Button>
  </form>}
  {!sessions.length?<p>Sin sesiones todavía. Crea un guion y dirige el proceso desde este expediente.</p>:
   <div style={style}>{sessions.map(a=><article key={a.id} style={itemStyle}>
    <h3>{a.title} · {names.get(a.link_id)??'Candidato privado'}</h3>
    <p><strong>{a.kind}</strong> · {a.status} · {a.duration_minutes} minutos</p>
    {a.scheduled_at&&<p>Fecha y hora prevista: {new Date(a.scheduled_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})} CDMX</p>}
    <p style={{whiteSpace:'pre-wrap'}}><strong>Guion:</strong> {a.instructions}</p>
    <p style={{whiteSpace:'pre-wrap'}}><strong>Criterios:</strong> {a.criteria}</p>
    {['in_progress','completed'].includes(a.status)&&<p><Link href={'/admin/crm/headhunting/operador?case='+encodeURIComponent(requestId)}>Crear scorecard estructurado y consultar el briefing</Link></p>}
    {a.status==='planned'&&<form action="/api/admin/crm/talent/operations" method="post">
     <input type="hidden" name="action" value="session_start"/><input type="hidden" name="requestId" value={requestId}/>
     <input type="hidden" name="sessionId" value={a.id}/>
     <Button type="submit">Iniciar sesión guiada</Button>
    </form>}
    {a.status==='in_progress'&&['assessment','roleplay'].includes(a.kind)&&
     <details style={{display:'grid',gap:10}}>
      <summary>Ejecutar motor nativo {a.kind==='assessment'?'Talent05':'Talent06'} desde este expediente</summary>
      <CaseNativeStudio requestId={requestId} sessionId={a.id} kind={a.kind as 'assessment'|'roleplay'}/>
     </details>}
    {a.status==='in_progress'&&<form action="/api/admin/crm/talent/operations" method="post" style={style}>
     <input type="hidden" name="action" value="session_finish"/><input type="hidden" name="requestId" value={requestId}/>
     <input type="hidden" name="sessionId" value={a.id}/>
     <TextField label="Calificación humana (0–100)" name="score" isRequired inputMode="numeric" />
     <TextArea label="Síntesis profesional (sin datos privados)" name="summary" maxLength={2400} minLength={12} isRequired rows={4} />
     <TextArea label="Observaciones exclusivas para Garciloga" name="privateNotes" maxLength={6000} rows={3} />
     <Button type="submit">Concluir y guardar evidencia privada</Button>
    </form>}
    {['planned','in_progress'].includes(a.status)&&<form action="/api/admin/crm/talent/operations" method="post">
     <input type="hidden" name="action" value="session_cancel"/><input type="hidden" name="requestId" value={requestId}/>
     <input type="hidden" name="sessionId" value={a.id}/>
     <Button variant="secondary" type="submit">Cancelar sesión</Button>
    </form>}
    {a.status==='completed'&&<><p><strong>Resultado humano:</strong> {a.score}/100</p>
     <p style={{whiteSpace:'pre-wrap'}}>{a.result_summary}</p>
     {a.private_notes&&<p><small>Observación privada: {a.private_notes}</small></p>}
     <p><Link href={'/admin/crm/talent?case='+requestId}>Revisar permisos y publicar evidencia</Link></p>
    </>}
   </article>)}</div>}
 </section>;
}
