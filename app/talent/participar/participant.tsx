'use client';
import {useEffect,useState,type FormEvent} from 'react';
import published from '../../../lib/position-curricula/published.json';
import Link from 'next/link';
import styles from './participant.module.css';
type Own={profiles:{id:string;program_key:string;professional_name:string;skills:string[];experience_level:string;discoverable:boolean;consent_at:string|null;consent_expires_at:string|null;revoked_at:string|null}[];
 requests:{id:string;company:string;program_key:string;service:string;status:string;href:string|null}[];policy:string};
const labels:Record<string,string>={junior:'Junior',mid:'Intermedio',senior:'Senior',unspecified:'No especificado'};
const role=(key:string)=>published.find(p=>p.key===key)?.title??key;
export default function Participant(){
 const [data,setData]=useState<Own|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [position,setPosition]=useState(published[0]?.key??''),[name,setName]=useState(''),[level,setLevel]=useState('unspecified'),[skills,setSkills]=useState(''),[optIn,setOptIn]=useState(false);
 async function load(){const r=await fetch('/api/talent/directory',{cache:'no-store'});const b=await r.json();if(!r.ok)throw Error(b.code);setData(b);}
 useEffect(()=>{load().catch(()=>setError('No podemos consultar los permisos de Talent en este momento.'));},[]);
 async function run(action:'join'|'revoke',input:Record<string,unknown>){
  setBusy(true);setMessage('');setError('');
  try{
   const r=await fetch('/api/talent/directory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...input})});
   const b=await r.json();if(!r.ok)throw Error(b.code);
   await load();setMessage(action==='join'?'Inscripción voluntaria registrada.':'Participación retirada y solicitudes pendientes canceladas.');
   if(action==='join')setOptIn(false);
  }catch(e){setError('No se guardó el cambio. '+(e instanceof Error?e.message:''));}finally{setBusy(false);}
 }
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!optIn)return;
  const values=skills.split(/[;,\n]+/).map(s=>s.trim()).filter(Boolean);
  void run('join',{program_key:position,professional_name:name,experience_level:level,skills:values,agree:true});
 }
 return <main className={styles.main}>
  <header className={styles.hero}><p className={styles.kicker}>GARCILOGA TALENT · PRIVACIDAD</p><h1>Decide si las empresas pueden descubrir tu especialidad.</h1>
   <p>Participar es voluntario. Las empresas solo ven tu posición, habilidades declaradas y nivel orientativo de forma anónima. Nadie recibe tu nombre, datos de contacto, CV, evaluaciones ni progreso de Academia sin una autorización adicional y específica.</p>
   <Link href="/inicio">Volver a Garciloga</Link>
  </header>
  <p role={error?'alert':'status'}>{error||message}</p>
  <div className={styles.columns}>
   <section className={styles.card}><h2>Participar por especialidad</h2>
    <form onSubmit={submit}>
     <label>Posición del catálogo<select value={position} onChange={e=>setPosition(e.target.value)} required>{published.map(p=><option value={p.key} key={p.key}>{p.title}</option>)}</select></label>
     <label>Nombre profesional (privado hasta aceptar una invitación)<input required minLength={2} maxLength={120} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label>
     <label>Nivel que declaras<select value={level} onChange={e=>setLevel(e.target.value)}>{Object.entries(labels).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
     <label>Habilidades que declaras (máximo 20, separadas por comas)<textarea required rows={3} maxLength={1250} value={skills} onChange={e=>setSkills(e.target.value)} placeholder="Atención al cliente, negociación, análisis de casos"/></label>
     <p className={styles.note}>Las habilidades autodeclaradas no se etiquetan como certificadas. Garciloga puede solicitar una evaluación específica antes de presentarte a una empresa.</p>
     <label className={styles.check}><input type="checkbox" checked={optIn} onChange={e=>setOptIn(e.target.checked)}/>Consiento que Garciloga incluya durante 180 días este perfil anónimo en búsquedas privadas empresariales y me contacte para solicitar autorización específica por cada proceso. Puedo retirar este permiso.</label>
     <button disabled={busy||!optIn||!position}>{busy?'Guardando…':'Autorizar participación por 180 días'}</button>
    </form>
   </section>
   <section className={styles.card}><h2>Mis permisos vigentes</h2>
    {!data&&<p>Cargando permisos…</p>}
    {data?.profiles.length===0&&<p>No has autorizado todavía ninguna especialidad.</p>}
    {data?.profiles.map(p=>{
     const active=p.discoverable&&!p.revoked_at&&!!p.consent_expires_at&&Date.parse(p.consent_expires_at)>Date.now();
     return <article key={p.id} className={styles.profile}><strong>{role(p.program_key)}</strong><p>{p.skills.join(', ')}</p>
      <p>{active?'Participación activa hasta '+new Date(p.consent_expires_at!).toLocaleDateString('es-MX'):'No visible para empresas'}</p>
      {active&&<button className={styles.outline} disabled={busy} onClick={()=>{if(confirm('¿Retirar esta especialidad del directorio? Se cancelarán sus invitaciones pendientes.'))void run('revoke',{program_key:p.program_key});}}>Retirar mi autorización</button>}
     </article>;
    })}
   </section>
  </div>
  <section className={styles.card}><h2>Mis invitaciones privadas</h2>
   <p>Solo aparecerán solicitudes revisadas por Garciloga. No hay bolsa de trabajo ni postulaciones abiertas.</p>
   {!data?.requests.length&&<p>Sin invitaciones de empresas por ahora.</p>}
   <div className={styles.invites}>{data?.requests.map(item=><article key={item.id} className={styles.profile}>
    <strong>{item.company} · {role(item.program_key)}</strong>
    <p>{item.service==='both'?'Evaluación y presentación':item.service==='evaluation'?'Evaluación':'Presentación'} · {item.status==='accepted'?'Aceptada':item.status==='declined'?'Rechazada':item.status==='invited'?'Esperando tu decisión':'En revisión'}</p>
    {item.href&&<Link href={item.href} className={styles.link}>Revisar qué datos autorizo compartir</Link>}
   </article>)}</div>
   <p className={styles.note}>Aceptar una invitación requiere aprobación explícita del tratamiento y del intercambio con la empresa indicada. Puedes rechazar sin perder tu formación o certificaciones. Las ofertas son decisiones humanas y no se garantizan.</p>
  </section>
 </main>;
}
