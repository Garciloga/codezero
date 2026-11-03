'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import type {WorkspaceData} from '../../../../lib/talent/operations/ui-types';
import styles from './search.module.css';
type Card={id:string;program_key:string;skills:string[];experience_level:string;verification:'self_reported'};
type Service='evaluation'|'presentation'|'both';
const level:Record<string,string>={junior:'Junior',mid:'Intermedio',senior:'Senior',unspecified:'Por definir'};
export default function CandidateDirectory({organizationId,program,clientId,service,canRequest}:{
 organizationId:string;program:string;clientId:string;service:Service;canRequest:boolean;
}){
 const [cards,setCards]=useState<Card[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [msg,setMsg]=useState(''),[err,setErr]=useState('');
 const [op,setOp]=useState<WorkspaceData|null>(null),[vacancy,setVacancy]=useState('');
 const endpoint='/api/talent/empresa/'+organizationId+'/directory';
 useEffect(()=>{setCards([]);setErr('');setMsg('');if(!program)return;
  let active=true;setLoading(true);
  fetch(endpoint+'?position='+encodeURIComponent(program),{cache:'no-store'})
   .then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.code??'UNAVAILABLE');if(active)setCards(b.profiles??[]);})
   .catch(()=>{if(active)setErr('El directorio todavía no está disponible para esta empresa.');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[endpoint,program]);
 useEffect(()=>{setVacancy('');setOp(null);if(!clientId)return;let active=true;
  fetch('/api/talent/operations/'+organizationId+'?client='+encodeURIComponent(clientId),{cache:'no-store'})
   .then(async r=>{const b=await r.json();if(!r.ok)throw Error();if(active)setOp(b as WorkspaceData);})
   .catch(()=>{if(active)setErr('No se pudo consultar el proceso autorizado de este cliente.');});
  return()=>{active=false;};
 },[organizationId,clientId]);
 const processes=(op?.vacancies??[]).filter(v=>
  v.client_id===clientId&&v.status==='open'&&op?.briefs.some(b=>b.vacancy_id===v.id&&b.program_key===program&&b.phase==='published'));
 async function request(card:Card){
  if(!canRequest||!vacancy||busy)return;
  setBusy(true);setErr('');setMsg('');
  try{
   const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    profileId:card.id,clientId,vacancyId:vacancy,service
   })});
   const d=await r.json();
   if(!r.ok)throw Error(d.code??'UNAVAILABLE');
   setMsg('Solicitud privada registrada. Garciloga revisará la invitación y el candidato podrá aceptarla o rechazarla. Referencia: '+d.id);
  }catch(e){setErr((e instanceof Error&&e.message==='TALENT_REQUEST_EXISTS')
   ?'Ya solicitaste este perfil para el proceso seleccionado. Revisa el estado con Garciloga.'
   :'No se pudo registrar la solicitud; revisa permisos, autorización del proceso y consentimiento vigente.');}
  finally{setBusy(false);}
 }
 return <section className={styles.card} aria-label="Directorio anónimo de talento autorizado">
  <h2>Coincidencias de talento con participación voluntaria</h2>
  <p className={styles.muted}>Solo se muestran personas que autorizaron su inclusión en la especialidad seleccionada. Los datos y el nivel son autodeclarados; Garciloga valida habilidades en la evaluación. La identidad permanece oculta hasta que la persona acepte una invitación específica.</p>
  {!program&&<p>Selecciona primero una posición del catálogo.</p>}
  {loading&&<p role="status">Consultando perfiles consentidos…</p>}
  {!!program&&!loading&&!cards.length&&<p>No hay perfiles inscritos y autorizados para esta especialidad todavía. Puedes registrar la solicitud de búsqueda y Garciloga podrá ampliar su red de talento sin publicar una bolsa de trabajo.</p>}
  {clientId&&!!cards.length&&<label>Proceso privado autorizado para enviar solicitud
   <select value={vacancy} onChange={e=>setVacancy(e.target.value)}>
    <option value="">Selecciona un proceso publicado de este puesto</option>
    {processes.map(v=><option key={v.id} value={v.id}>{v.title} · {v.id.slice(0,8)}</option>)}
   </select>
  </label>}
  {clientId&&!processes.length&&!!cards.length&&<p className={styles.muted}>Primero registra y autoriza la solicitud del puesto en <Link href={'/talent/operaciones/'+organizationId}>Operaciones Talent</Link> (revisión, autorización y publicación privada). Publicar este proceso no crea un anuncio de empleo abierto.</p>}
  {!!cards.length&&<div className={styles.matchGrid}>{cards.map((p,i)=><article className={styles.match} key={p.id}>
   <p className={styles.eyebrow}>PERFIL ANÓNIMO · {String(i+1).padStart(2,'0')}</p>
   <h3>Especialista · {level[p.experience_level]??'Por definir'}</h3>
   <p className={styles.muted}>Habilidades autodeclaradas: {p.skills.join(' · ')}</p>
   <p className={styles.muted}>Evidencia verificada: pendiente de evaluación especializada.</p>
   <button className={styles.primary} type="button" disabled={!canRequest||!clientId||!vacancy||busy}
    onClick={()=>void request(p)}>{busy?'Registrando…':service==='both'?'Solicitar evaluación y presentación':service==='evaluation'?'Solicitar evaluación':'Solicitar presentación'}</button>
  </article>)}</div>}
  {err&&<p role="alert" className={styles.error}>{err}</p>}
  {msg&&<p role="status" className={styles.confirm}>{msg}</p>}
  <p className={styles.muted}>El envío no revela identidad ni CV, no crea una postulación y no autoriza pagos. Garciloga valida la solicitud antes de emitir una invitación individual.</p>
 </section>;
}
