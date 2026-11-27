'use client';
import {useState} from 'react';
import {useLanguage} from './localization/provider';
import {translateTree} from '../../lib/localization/tree';
import {translator} from '../../lib/localization/shared';
import experienceMessages from '../../lib/skills-intelligence/experience-i18n.json';
import Link from 'next/link';
import {ENTRY_PATHS,REFLECTION_SKILLS,SELF_RATING_LABELS,EXAMPLE_TEAM,reflectionResult,type SkillKey} from '../../lib/skills-intelligence/public-experience';
import { Button } from "../ui";

type PathKey=keyof typeof ENTRY_PATHS;
type Perspective='person'|'leader'|'company';
const perspectives:Record<Perspective,string>={person:'Profesional',leader:'Team Leader',company:'Administración'};

export default function LaunchExperience(){
 const {locale}=useLanguage();
 const translated=translator(experienceMessages[locale]);
 const [path,setPath]=useState<PathKey>('professional');
 const [ratings,setRatings]=useState<Partial<Record<SkillKey,number>>>({});
 const [perspective,setPerspective]=useState<Perspective>('leader');
 const reflection=reflectionResult(ratings);
 const chosen=ENTRY_PATHS[path];
 return translateTree(<div className="gl-experience-widgets">
   <section className="gl-experience-section" aria-labelledby="gl-entry-title">
     <div className="gl-heading"><span className="pill">01 · Bienvenida orientada a tu objetivo</span><h2 id="gl-entry-title">Encuentra tu primer paso</h2>
       <p>Selecciona qué te interesa. No necesitas entregar datos ni abrir una cuenta para explorar las opciones.</p></div>
     <div className="gl-choice-grid" role="group" aria-label="Objetivo principal">
       {(Object.entries(ENTRY_PATHS) as [PathKey,typeof chosen][]).map(([key,entry])=><button
         type="button" key={key} className={'gl-choice'+(path===key?' is-selected':'')}
         aria-pressed={path===key} onClick={()=>setPath(key)}>
         <strong>{entry.title}</strong><span>{entry.detail}</span>
       </button>)}
     </div>
     <div className="gl-result" aria-live="polite"><strong>Tu siguiente paso recomendado</strong><p>{chosen.detail}</p>
       <Link className="btn accent" href={chosen.href}>{chosen.action}</Link>
     </div>
   </section>
   <section className="gl-experience-section" aria-labelledby="gl-reflection-title">
    <div className="gl-heading"><span className="pill">02 · Punto de partida</span><h2 id="gl-reflection-title">Autoexploración de habilidades</h2>
      <p>Ejemplo sobre Customer Support. Califica cómo te sientes hoy ante cada situación. La actividad es orientativa; no es un examen ni una medición validada.</p></div>
    <div className="gl-reflection-grid">
      {REFLECTION_SKILLS.map(s=><fieldset className="gl-fieldset" key={s.key}>
       <legend>{s.title}</legend><p>{s.prompt}</p>
       <label>Mi percepción actual
         <select value={ratings[s.key]??''} onChange={e=>setRatings(old=>({...old,[s.key]:e.target.value===''?undefined:Number(e.target.value)}))}>
          <option value="">Elegir una respuesta</option>
          {SELF_RATING_LABELS.map((label,i)=><option value={i} key={label}>{label}</option>)}
         </select>
       </label>
      </fieldset>)}
    </div>
    <div className="gl-result" aria-live="polite">
      {reflection.ready&&reflection.focus?<><strong>{translated('Área para explorar: {0}').replace('{0}',translated(reflection.focus.title))}</strong>
       <p>Podrías empezar por practicar esta habilidad. La recomendación se basa exclusivamente en tus respuestas, no en una evaluación profesional.</p>
       <div className="public-actions"><Link className="btn accent" href="/programas/customer_support">Explorar Customer Support</Link>
        <Button variant="secondary" onClick={()=>setRatings({})}>Reiniciar respuestas</Button></div></>
      :<p>{translated('Respuestas completadas: {0} de {1}. El resultado aparecerá cuando termines.').replace('{0}',String(reflection.answered)).replace('{1}',String(REFLECTION_SKILLS.length))}</p>}
      <p className="muted">Las respuestas permanecen en esta página mientras está abierta. No se envían al servidor, no se guardan y no afectan los permisos.</p>
    </div>
   </section>
   <section className="gl-experience-section" aria-labelledby="gl-enterprise-title">
     <div className="gl-heading"><span className="pill">03 · Demostración ejecutiva · Datos totalmente ficticios</span>
       <h2 id="gl-enterprise-title">Un mismo equipo, tres perspectivas</h2>
       <p>Empresa ficticia Faro, semana 3 de un escenario ilustrativo. Ninguna cifra procede de usuarios reales.</p>
     </div>
     <div className="gl-tabs" role="group" aria-label="Perspectiva de la demostración">
       {(Object.entries(perspectives) as [Perspective,string][]).map(([key,label])=>
         <button key={key} className={perspective===key?'is-selected':''} type="button" onClick={()=>setPerspective(key)}
           aria-pressed={perspective===key}>{label}</button>)}
     </div>
     <div className="gl-preview" aria-live="polite">
       {perspective==='person'?<><h3>Mi ruta profesional</h3>
         <div className="gl-metrics"><div><strong>82%</strong><span>Avance ficticio</span></div><div><strong>4</strong><span>Revisiones ficticias</span></div><div><strong>1</strong><span>Próxima actividad</span></div></div>
         <p>Mariana ve sus actividades y evidencias propias. Su equipo no ve automáticamente las respuestas ni su árbol individual de decisiones.</p>
         <Link href="/pasaporte">Conocer el pasaporte real</Link>
       </>:perspective==='leader'?<><h3>Personas y acompañamiento</h3>
         <ul className="gl-team">{EXAMPLE_TEAM.map(person=><li key={person.name}>
          <div><strong>{person.name}</strong><span>{person.position} · {person.progress}% ilustrativo</span></div>
          <progress value={person.progress} max={100} aria-label={translated('Avance ficticio de {0}').replace('{0}',person.name)}/>
          <small>{translated('Práctica a reforzar: {0}').replace('{0}',translated(person.help))}</small>
         </li>)}</ul><p>La herramienta real limita la visibilidad por rol y pertenencia al equipo. Esta muestra no contiene decisiones privadas.</p>
       </>:<><h3>Indicadores empresariales</h3>
         <div className="gl-metrics"><div><strong>5</strong><span>Personas ficticias</span></div><div><strong>68%</strong><span>Avance ficticio</span></div><div><strong>15</strong><span>Revisiones ficticias</span></div></div>
         <p>Los reportes reales diferencian actividades revisadas, objetivos y competencias con evidencia suficiente. No infieren automáticamente productividad ni retorno financiero.</p>
         <Link href="/companies">Conocer la oferta empresarial</Link>
       </>}
     </div>
   </section>
 </div>,translated);
}
