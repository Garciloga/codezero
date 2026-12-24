'use client';
import LocalizedClient from "../../../components/localization/client";
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import styles from './portal.module.css';
import { Button, TextArea, TextField } from "../../../ui";
type Criterion={name:string;weight:number};
type Invitation={id:string;candidate_code:string;status:string;expires_at:string;consent_expires_at:string|null};
type Response={id:string;invite_id:string;answer:string;submitted_at:string};
type Review={id:string;response_id:string;weighted_score:number;ratings:{name:string;weight:number;score:number;evidence:string}[]};
type Payload={
 request:{id:string;position_title:string;status:string};
 exercise:{prompt:string;rubric:Criterion[];state:string}|null;
 invites:Invitation[];responses:Response[];reviews:Review[];limit:number
};
const fmt=(date:string)=>new Date(date).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'});
export default function EvaluationPanel({requestId,paid}:{requestId:string;paid:boolean}){
 const [data,setData]=useState<Payload|null>(null),[loading,setLoading]=useState(true),
  [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
 const [link,setLink]=useState('');
 const load=useCallback(async()=>{
  const res=await fetch('/api/talent/on-demand/evaluations?requestId='+encodeURIComponent(requestId),{credentials:'same-origin',cache:'no-store'});
  const result=await res.json();if(!res.ok)throw Error(result.code??'UNAVAILABLE');
  setData(result as Payload);
 },[requestId]);
 useEffect(()=>{
  if(!paid){setLoading(false);return;}
  let active=true;void load().catch(()=>{if(active)setError('No se pudieron cargar las evaluaciones privadas.');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[paid,load]);
 async function mutate(action:string,detail:Record<string,unknown>,notice:string){
  if(busy)return;setBusy(true);setError('');setSuccess('');
  try{
   const r=await fetch('/api/talent/on-demand/evaluations',{method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action,requestId,...detail})});
   const result=await r.json();if(!r.ok)throw Error(result.code??'UNAVAILABLE');
   if(action==='invite')setLink(String(result.privateUrl||''));
   await load();setSuccess(notice);
  }catch(e){setError('No se completó la operación: '+(e instanceof Error?e.message:'UNAVAILABLE'));}
  finally{setBusy(false);}
 }
 function saveExercise(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=new FormData(event.currentTarget);
  const rubric=String(form.get('rubric')||'').split('\n').filter(v=>v.trim()).map(row=>{
   const [name,weight]=row.split('|');return {name:(name||'').trim(),weight:Number((weight||'').trim())};
  });
  void mutate('exercise',{prompt:String(form.get('prompt')||''),rubric},'Ejercicio publicado y rúbrica guardada.');
 }
 function invite(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const f=new FormData(event.currentTarget);
  void mutate('invite',{candidateCode:String(f.get('candidateCode')||''),candidateEmail:String(f.get('candidateEmail')||'')},
   'Invitación privada generada. Comparte el enlace directamente con la persona indicada.');
 }
 function review(event:FormEvent<HTMLFormElement>,responseId:string,rubric:Criterion[]){
  event.preventDefault();const f=new FormData(event.currentTarget);
  const ratings=rubric.map((criterion,i)=>({name:criterion.name,
   score:Number(f.get('score-'+i)),evidence:String(f.get('evidence-'+i)||'')}));
  void mutate('review',{responseId,ratings},'Evaluación humana registrada y promedio ponderado calculado.');
 }
 if(!paid)return <LocalizedClient><section className={styles.profile}>
  <h3>Evaluaciones de Talent por uso</h3>
  <p className={styles.muted}>Las evaluaciones, invitaciones y rúbricas solo se activan después de verificar el pago del servicio. No hay datos simulados.</p>
 </section></LocalizedClient>;
 return <LocalizedClient><section className={styles.section}>
  <h3>Laboratorio privado de evaluación · {data?.request.position_title??'Talent On Demand'}</h3>
  <p className={styles.muted}>Servicio por uso habilitado por pago verificado. La empresa redacta un ejercicio auténtico, invita directamente a sus candidatos y realiza una evaluación humana con criterios y evidencias ponderados. No hay bolsa de empleo.</p>
  {loading&&<p>Cargando herramientas…</p>}
  {error&&<p role="alert">{error}</p>}
  {success&&<p role="status">{success}</p>}
  {data&&<>
   <details className={styles.details} open={!data.exercise}>
    <summary>{data.exercise?'Ver y editar ejercicio':'1. Crear ejercicio profesional y rúbrica'}</summary>
    {data.invites.some(i=>i.status==='accepted'||i.status==='revoked')&&
     <p className={styles.muted}>Los criterios quedan congelados desde la primera aceptación para impedir cambios retrospectivos de puntuación.</p>}
    <form className={styles.fields} onSubmit={saveExercise}>
     <TextArea label="Escenario profesional / caso de uso (80–6000 caracteres)" className={styles.fullLabel} name="prompt" maxLength={6000} minLength={80} placeholder="Describe una situación realista del puesto, el objetivo, sus limitaciones y las decisiones que debe explicar la persona candidata." defaultValue={data.exercise?.prompt??''} isRequired rows={7} />
     <TextArea label="Rúbrica: competencia | peso (2–10 criterios, pesos enteros suman 100)" className={styles.fullLabel} name="rubric" defaultValue={data.exercise?.rubric?.map(c=>c.name+' | '+c.weight).join('\n')||
       'Competencias técnicas | 40\nToma de decisiones | 35\nAnálisis de resultados | 25'} isRequired rows={5} />
     <div><Button variant="secondary" type="submit" disabled={busy||data.invites.some(i=>i.status==='accepted'||i.status==='revoked')}>
      {data.exercise?'Guardar ajustes de rúbrica':'Publicar ejercicio'}</Button></div>
    </form>
   </details>
   {data.exercise&&<details className={styles.details} open={data.invites.length===0}>
    <summary>2. Invitar candidatos de tu propio proceso ({data.invites.length}/{data.limit})</summary>
    <p className={styles.muted}>La invitación no crea un perfil público. Solo el correo verificado de la persona indicada podrá abrirla. El enlace se muestra una sola vez y se debe compartir de forma privada.</p>
    <form className={styles.fields} onSubmit={invite}>
     <TextField label="Clave interna de candidato" name="candidateCode" maxLength={80} minLength={2} placeholder="Candidato A" isRequired />
     <TextField label="Correo del candidato" name="candidateEmail" placeholder="persona@ejemplo.com" isRequired type="email" />
     <div><Button variant="secondary" type="submit" disabled={busy||data.invites.length>=data.limit}>Generar invitación privada</Button></div>
    </form>
    {link&&<p><strong>Enlace privado (guárdalo ahora):</strong> <code style={{overflowWrap:'anywhere'}}>{link}</code></p>}
    {data.invites.length>0&&<ul>{data.invites.map(i=><li key={i.id}>
     <strong>{i.candidate_code}</strong> · {i.status} · Invitación vence {fmt(i.expires_at)}
    </li>)}</ul>}
   </details>}
   {data.responses.length>0&&<section className={styles.section}>
    <h3>3. Respuestas recibidas y evaluación verificable</h3>
    {data.responses.map(response=>{
     const i=data.invites.find(i=>i.id===response.invite_id);
     const existing=data.reviews.find(r=>r.response_id===response.id);
     const rubric=data.exercise?.rubric??[];
     return <article className={styles.profile} key={response.id}>
      <p><strong>{i?.candidate_code??'Candidato'}</strong> · Entregado {fmt(response.submitted_at)}</p>
      <p style={{whiteSpace:'pre-wrap'}}>{response.answer}</p>
      {existing?<div>
       <strong>Resultado ponderado: {existing.weighted_score}%</strong>
       <ul>{existing.ratings.map(c=><li key={c.name}>
        {c.name}: {c.score}/100 · peso {c.weight}% · {c.evidence}
       </li>)}</ul>
       <p className={styles.muted}>Resultado de revisión humana con evidencia; no es una evaluación psicométrica ni una predicción de desempeño.</p>
      </div>:<form className={styles.fields} onSubmit={e=>review(e,response.id,rubric)}>
       {rubric.map((criterion,index)=><div className={styles.full} key={criterion.name}>
        <strong>{criterion.name} · {criterion.weight}%</strong>
        <div className={styles.fields}>
         <TextField label="Calificación (0–100)" name={'score-'+index} isRequired inputMode="numeric" />
         <TextArea label="Evidencia verificable" name={'evidence-'+index} maxLength={1500} minLength={20} placeholder="Razona la puntuación citando la respuesta o una observación profesional." isRequired rows={2} />
        </div>
       </div>)}
       <div><Button type="submit" disabled={busy}>Guardar evaluación y calcular promedio</Button></div>
      </form>}
     </article>;
    })}
   </section>}
  </>}
 </section></LocalizedClient>;
}