'use client';
import {useCallback,useEffect,useState} from 'react';
type Criterion={name:string;weight:number};
type Exercise={company:string;position:string;candidateCode:string;status:string;policyVersion:string;prompt:string;rubric:Criterion[];
 canAccept:boolean;canRevoke:boolean;canSubmit:boolean;consentExpiresAt:string|null;submitted:{answer:string;submitted_at:string}|null};
export default function CandidateEvaluation({token}:{token:string}){
 const [data,setData]=useState<Exercise|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [processing,setProcessing]=useState(false),[sharing,setSharing]=useState(false),[answer,setAnswer]=useState('');
 const load=useCallback(async()=>{
  const resp=await fetch('/api/talent/on-demand/evaluations/candidate?token='+encodeURIComponent(token),{cache:'no-store'});
  const body=await resp.json();
  if(!resp.ok)throw Error(body.code??'UNAVAILABLE');
  setData(body as Exercise);
 },[token]);
 useEffect(()=>{void load().catch(()=>setError('No puedes abrir este ejercicio con la cuenta actual, o el servicio no está disponible.'));},[load]);
 const post=async(action:'accept'|'decline'|'revoke'|'submit')=>{
  if(!data||busy)return;setError('');setBusy(true);
  try{
   const resp=await fetch('/api/talent/on-demand/evaluations/candidate',{
    method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',
    body:JSON.stringify({token,action,policyVersion:data.policyVersion,processing,sharing,...(action==='submit'?{answer}: {})})
   });
   const response=await resp.json();if(!resp.ok)throw Error(response.code??'UNAVAILABLE');
   await load();
  }catch(e){setError('No se pudo registrar el cambio: '+(e instanceof Error?e.message:'UNAVAILABLE'));}
  finally{setBusy(false);}
 };
 return <main className="wrap" style={{maxWidth:850,paddingBlock:32}}>
  <section className="card" style={{display:'grid',gap:16}}>
   <p className="muted">GARCILOGA TALENT · EVALUACIÓN PRIVADA</p>
   <h1>Ejercicio profesional por invitación</h1>
   {error&&<p role="alert">{error}</p>}
   {!data?<p>Verificando cuenta e invitación…</p>:<>
    <p><strong>Empresa:</strong> {data.company} · <strong>Posición:</strong> {data.position}</p>
    <p><strong>Identificador:</strong> {data.candidateCode} · <strong>Estado:</strong> {data.status}</p>
    <p>La empresa preparó este ejercicio para valorar conocimientos y decisiones de trabajo. Tus respuestas solo se comparten con esta empresa mientras mantengas tu consentimiento; no se publica un perfil en una bolsa de trabajo.</p>
    {data.prompt?<section>
     <h2>Ejercicio solicitado</h2>
     <p style={{whiteSpace:'pre-wrap'}}>{data.prompt}</p>
     <h3>Criterios de evaluación</h3>
     <ul>{data.rubric.map(r=><li key={r.name}>{r.name} · {r.weight}%</li>)}</ul>
     <p className="muted">La empresa evaluará tu respuesta con evidencia por competencia. Las puntuaciones no se generan automáticamente con inteligencia artificial.</p>
    </section>:data.canAccept?<p className="muted">El ejercicio y sus criterios estarán disponibles una vez que autorices su tratamiento y envío a la empresa para esta evaluación.</p>:null}
    {data.canAccept&&<section style={{display:'grid',gap:12}}>
     <h2>Autorización específica</h2>
     <label><input type="checkbox" checked={processing} onChange={e=>setProcessing(e.target.checked)}/> Comprendo el tratamiento de mi respuesta para esta evaluación.</label>
     <label><input type="checkbox" checked={sharing} onChange={e=>setSharing(e.target.checked)}/> Autorizo compartir mi respuesta profesional únicamente con <strong>{data.company}</strong> para esta vacante. Puedo retirar la autorización.</label>
     <p className="muted">La autorización tiene una vigencia máxima de 90 días.</p>
     <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <button className="btn accent" type="button" disabled={busy||!processing||!sharing} onClick={()=>void post('accept')}>Autorizar ejercicio</button>
      <button className="btn secondary" type="button" disabled={busy} onClick={()=>void post('decline')}>Rechazar invitación</button>
     </div>
    </section>}
    {data.canSubmit&&<section style={{display:'grid',gap:12}}>
     <h2>Tu respuesta</h2>
     <p>Describe cómo abordarías el escenario, tus decisiones, justificación y el resultado esperado. Evita información sensible de terceros.</p>
     <textarea rows={10} maxLength={10000} minLength={100} value={answer} onChange={e=>setAnswer(e.target.value)}
      placeholder="Explica la situación, tus decisiones y cómo medirías sus resultados…" aria-label="Respuesta al ejercicio profesional"/>
     <p className="muted">{answer.trim().length} / 10,000 caracteres · mínimo 100</p>
     <button className="btn accent" type="button" disabled={busy||answer.trim().length<100||answer.trim().length>10000}
      onClick={()=>void post('submit')}>Entregar respuesta</button>
    </section>}
    {data.submitted&&<section>
     <h2>Respuesta entregada</h2>
     <p>Registrada el {new Date(data.submitted.submitted_at).toLocaleString('es-MX')}.</p>
     <p style={{whiteSpace:'pre-wrap'}}>{data.submitted.answer}</p>
     <p className="muted">La empresa revisará el ejercicio. No existe puntuación automática ni decisión de contratación.</p>
    </section>}
    {data.canRevoke&&<section><button className="btn secondary" type="button" disabled={busy}
      onClick={()=>void post('revoke')}>Retirar autorización de esta evaluación</button></section>}
    {!data.canAccept&&!data.canSubmit&&!data.canRevoke&&!data.submitted&&<p>Esta invitación no permite nuevas acciones.</p>}
   </>}
  </section>
 </main>;
}