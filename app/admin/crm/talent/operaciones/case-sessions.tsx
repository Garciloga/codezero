import CaseNativeStudio from './case-native-studio';
import Link from 'next/link';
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
   <label>Candidato autorizado<select name="linkId" required>{candidates.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
   <label>Formato<select name="kind"><option value="interview">Entrevista estructurada</option><option value="assessment">Caso práctico / evaluación</option><option value="roleplay">Roleplay guiado</option></select></label>
   <label>Nombre de la sesión<input name="title" required minLength={3} maxLength={180} placeholder="Entrevista por competencias"/></label>
   <label>Guion y situaciones a presentar<textarea name="instructions" required minLength={15} maxLength={6000} rows={4} placeholder="Preguntas, contexto y decisiones del ejercicio"/></label>
   <label>Criterios observables de evaluación<textarea name="criteria" required minLength={8} maxLength={3000} rows={3} placeholder="Competencias, indicadores y ponderación"/></label>
   <label>Fecha y hora previstas (hora CDMX)<input type="datetime-local" name="scheduledAt"/></label>
   <label>Duración estimada (minutos)<input type="number" name="durationMinutes" min={10} max={240} defaultValue={45} required/></label>
   <button className="btn">Preparar sesión en el expediente</button>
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
     <button className="btn">Iniciar sesión guiada</button>
    </form>}
    {a.status==='in_progress'&&['assessment','roleplay'].includes(a.kind)&&
     <details style={{display:'grid',gap:10}}>
      <summary>Ejecutar motor nativo {a.kind==='assessment'?'Talent05':'Talent06'} desde este expediente</summary>
      <CaseNativeStudio requestId={requestId} sessionId={a.id} kind={a.kind as 'assessment'|'roleplay'}/>
     </details>}
    {a.status==='in_progress'&&<form action="/api/admin/crm/talent/operations" method="post" style={style}>
     <input type="hidden" name="action" value="session_finish"/><input type="hidden" name="requestId" value={requestId}/>
     <input type="hidden" name="sessionId" value={a.id}/>
     <label>Calificación humana (0–100)<input type="number" name="score" min={0} max={100} required/></label>
     <label>Síntesis profesional (sin datos privados)<textarea name="summary" minLength={12} maxLength={2400} required rows={4}/></label>
     <label>Observaciones exclusivas para Garciloga<textarea name="privateNotes" maxLength={6000} rows={3}/></label>
     <button className="btn">Concluir y guardar evidencia privada</button>
    </form>}
    {['planned','in_progress'].includes(a.status)&&<form action="/api/admin/crm/talent/operations" method="post">
     <input type="hidden" name="action" value="session_cancel"/><input type="hidden" name="requestId" value={requestId}/>
     <input type="hidden" name="sessionId" value={a.id}/>
     <button className="btn secondary">Cancelar sesión</button>
    </form>}
    {a.status==='completed'&&<><p><strong>Resultado humano:</strong> {a.score}/100</p>
     <p style={{whiteSpace:'pre-wrap'}}>{a.result_summary}</p>
     {a.private_notes&&<p><small>Observación privada: {a.private_notes}</small></p>}
     <p><Link href={'/admin/crm/talent?case='+requestId}>Revisar permisos y publicar evidencia</Link></p>
    </>}
   </article>)}</div>}
 </section>;
}
