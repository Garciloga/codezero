'use client';
import {useEffect,useState,type FormEvent} from 'react';
import { Button, TextArea } from "../../../../ui";
type RubricCriterion={id:string;title:string;question:string;observable:string;anchors:string[];weight:number};
type Rubric={title:string;version:string;criteria:RubricCriterion[]};
type DecisionView={finished:boolean;stage:number;total:number;title?:string;node:string;choices:{id:string;label:string}[];consequence?:{triggered:number}|null};
type State={kind:'assessment'|'roleplay';rubric?:Rubric;view?:DecisionView|null;revision:number;ready?:boolean;caseName?:string};
type Observation={response:string;justification:string;score:number};
export default function CaseNativeStudio({requestId,sessionId,kind}:{requestId:string;sessionId:string;kind:'assessment'|'roleplay'}){
 const [data,setData]=useState<State|null>(null),[obs,setObs]=useState<Record<string,Observation>>({});
 const [recommendation,setRecommendation]=useState(''),[rationale,setRationale]=useState('');
 const [choice,setChoice]=useState(''),[reason,setReason]=useState(''),[confidence,setConfidence]=useState(70);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState('');
 const endpoint='/api/admin/crm/talent/native';
 useEffect(()=>{
  let active=true;
  fetch(endpoint+'?requestId='+encodeURIComponent(requestId)+'&sessionId='+encodeURIComponent(sessionId),{cache:'no-store'})
   .then(async r=>{const x=await r.json();if(!r.ok)throw Error(x.code);if(active)setData(x);})
   .catch(()=>{if(active)setError('No se puede abrir el motor nativo de esta sesión. Comprueba el estado y permisos del expediente.');});
  return()=>{active=false;};
 },[requestId,sessionId]);
 async function send(payload:Record<string,unknown>){
  if(!data||busy)return;
  setBusy(true);setError('');
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...payload,requestId,sessionId,expectedRevision:data.revision})});
   const result=await response.json();
   if(!response.ok)throw Error(result.code??'TALENT_NATIVE_UNAVAILABLE');
   if(result.completed){setDone('Resultado humano registrado y evidencia privada creada automáticamente. Recarga el expediente para publicarla cuando se cumplan los permisos.');return;}
   setData(old=>old?{...old,ready:true,view:result.view,revision:result.revision}:old);
   setChoice('');setReason('');
  }catch(e){setError(e instanceof Error?e.message:'No se guardó la decisión. Recarga el expediente.');}
  finally{setBusy(false);}
 }
 function observe(id:string,patch:Partial<Observation>){
  setObs(old=>({...old,[id]:{response:old[id]?.response??'',justification:old[id]?.justification??'',score:old[id]?.score??0,...patch}}));
 }
 function submitAssessment(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!data?.rubric||!recommendation.trim())return;
  const observations=data.rubric.criteria.map(c=>({
   criterionId:c.id,response:obs[c.id]?.response??'',notes:'',
   justification:obs[c.id]?.justification??'',score:obs[c.id]?.score??0,
   evidenceIds:[]
  }));
  if(observations.some(o=>o.score<1||o.score>4||o.response.trim().length<3||o.justification.trim().length<8)){
   setError('Completa la respuesta observada, justificación y ancla 1–4 de todos los criterios.');
   return;
  }
  void send({action:'assessment_finish',review:{status:'human_validated',observations,recommendation:recommendation.trim()}});
 }
 return <section style={{display:'grid',gap:12,padding:14,border:'1px solid var(--border,#a6b8ad)',borderRadius:12}}>
  <h4>{kind==='assessment'?'Talent05 · rúbrica oficial por puesto':'Talent06 · árbol de decisiones y roleplay'}</h4>
  <p><small>Esta herramienta utiliza el motor de Garciloga dentro del expediente privado. El propietario dirige y revisa la sesión; no clasifica ni contrata personas automáticamente. La evidencia resultante no se comparte sin consentimiento adicional.</small></p>
  {error&&<p role="alert">{error}</p>}
  {done&&<p role="status">{done}</p>}
  {!data&&!error&&<p>Consultando el motor de evaluación…</p>}
  {data&&!done&&data.kind==='assessment'&&data.rubric&&<form onSubmit={submitAssessment} style={{display:'grid',gap:16}}>
   <p><strong>{data.rubric.title}</strong> · versión {data.rubric.version} · {data.rubric.criteria.length} criterios oficiales</p>
   {data.rubric.criteria.map(c=><fieldset key={c.id} style={{border:'1px solid var(--border,#a6b8ad)',padding:12,borderRadius:10}}>
    <legend><strong>{c.title}</strong> · peso {c.weight}</legend>
    <p>{c.question}</p><p><small>Observable: {c.observable}</small></p>
    <TextArea label="Respuesta o evidencia observada" value={obs[c.id]?.response??''} onChange={e=>observe(c.id,{response:e})} isRequired rows={2} />
    <label>Ancla de puntuación<select value={obs[c.id]?.score??0} required
      onChange={e=>observe(c.id,{score:Number(e.target.value)})}>
     <option value={0}>Seleccionar ancla</option>
     {c.anchors.map((anchor,index)=><option key={index} value={index+1}>{index+1} · {anchor}</option>)}
    </select></label>
    <TextArea label="Justificación humana" minLength={8} value={obs[c.id]?.justification??''} onChange={e=>observe(c.id,{justification:e})} isRequired rows={2} />
   </fieldset>)}
   <TextArea label="Conclusión del evaluador" maxLength={4000} minLength={10} value={recommendation} onChange={e=>setRecommendation(e)} isRequired rows={4} />
   <Button type="submit" disabled={busy}>Validar rúbrica y terminar sesión Talent05</Button>
  </form>}
  {data&&!done&&data.kind==='roleplay'&&<>
   <p><strong>{data.caseName}</strong></p>
   {!data.ready&&<Button disabled={busy} onClick={()=>void send({action:'simulation_start'})}>Iniciar árbol de decisiones Talent06</Button>}
   {data.ready&&data.view&&!data.view.finished&&<form onSubmit={e=>{
    e.preventDefault();if(!choice||reason.trim().length<3)return;
    void send({action:'simulation_decide',command:{
     requestId:crypto.randomUUID(),node:data.view?.node,choice,reason:reason.trim(),
     confidence,assistance:'independent'
    }});
   }} style={{display:'grid',gap:12}}>
    <p><strong>Etapa {data.view.stage}/{data.view.total}</strong> · {data.view.title}</p>
    {data.view.choices.map(c=><label key={c.id} style={{display:'flex',gap:8,alignItems:'start'}}>
     <input type="radio" name={'choice-'+sessionId} checked={choice===c.id} onChange={()=>setChoice(c.id)} required/>
     <span>{c.label}</span>
    </label>)}
    <TextArea label="Justifica tu decisión" maxLength={300} minLength={3} value={reason} onChange={e=>setReason(e)} isRequired rows={3} />
    <label>Confianza en la decisión: {confidence}%<input type="range" min={0} max={100} value={confidence} onChange={e=>setConfidence(Number(e.target.value))}/></label>
    {data.view.consequence&&<p><small>La decisión anterior afectó la evolución del caso. Consecuencias posteriores activadas: {data.view.consequence.triggered}.</small></p>}
    <Button type="submit" disabled={busy||!choice||reason.trim().length<3}>Registrar decisión y continuar</Button>
   </form>}
   {data.ready&&data.view?.finished&&<form onSubmit={e=>{e.preventDefault();void send({action:'simulation_finish',rationale:rationale.trim()});}} style={{display:'grid',gap:10}}>
    <p>Árbol terminado. Registra tu revisión humana del desempeño en este caso ficticio. La calificación usa anclas del motor Talent06, no predice contratación.</p>
    <TextArea label="Fundamento humano de la evaluación" maxLength={600} minLength={10} value={rationale} onChange={e=>setRationale(e)} isRequired rows={3} />
    <Button type="submit" disabled={busy||rationale.trim().length<10}>Finalizar simulación revisada y crear evidencia privada</Button>
   </form>}
  </>}
 </section>;
}
