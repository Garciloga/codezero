'use client';

import LocalizedClient from '../localization/client';
import {useMemo,useState} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {Activity,ArrowLeft,ArrowRight,BookOpenCheck,CalendarDays,GitBranch,LockKeyhole,Network,ShieldCheck,Target,UserRound} from 'lucide-react';
// Keep the scenario narrative catalog out of the Teams localization key traversal.
type TeamDecisionMapSnapshot=import('../../../lib/detroid/team-decision-map').TeamDecisionMapSnapshot;
import type {RecordedPositionPortfolio} from '../../../lib/enterprise-position-trajectory';
import styles from './enterprise-position-trajectory.module.css';

const TeamDecisionMap=dynamic(()=>import('../prisma-team-decision-map/team-decision-map'),{
 loading:()=> <p role="status">Cargando el mapa de decisiones consentidas…</p>,
});
type Skill={key:string;name:string;level:number;expected:number|null;count:number};
type Props={
 organizationId:string;
 member:{id:string;name:string;position:string|null;learningRoute:string|null;goal:string|null;
   percent:number|null;href:string;skills:Skill[];skillAvailable:boolean};
 portfolio:RecordedPositionPortfolio;
 snapshots:{attemptId:string;snapshot:TeamDecisionMapSnapshot}[];
};
const expected=(n:number|null)=>n!==null&&Number.isInteger(n)&&n>=1&&n<=4;
const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('');
export default function EnterprisePositionTrajectory({organizationId,member,portfolio,snapshots}:Props){
 const [attemptId,setAttemptId]=useState(portfolio.attempts[0]?.attemptId??null);
 const [nodeId,setNodeId]=useState<string|null>(null);
 const attempt=portfolio.attempts.find(a=>a.attemptId===attemptId)??portfolio.attempts[0]??null;
 const snapshot=snapshots.find(s=>s.attemptId===attempt?.attemptId)?.snapshot??null;
 const node=attempt?.nodes.find(x=>x.id===nodeId)??attempt?.nodes.at(-1)??null;
 const effects=useMemo(()=>attempt&&node?attempt.effects.filter(x=>x.from===node.id||x.to===node.id):[],[attempt,node]);
 const nodeMap=new Map(attempt?.nodes.map(x=>[x.id,x])??[]);
 const gaps=member.skills.filter(s=>expected(s.expected)&&s.level<s.expected!);
 const root='/teams/'+encodeURIComponent(organizationId)+'/suite-360';
 const atlas=root+'/atlas?'+new URLSearchParams({integrante:member.id});
 const decision=attempt?root+'?'+new URLSearchParams({vista:'decisiones',integrante:member.id,intento:attempt.attemptId}):null;
 return <LocalizedClient><div className={styles.root} aria-label="Trayectoria PRISMA real vinculada al perfil de puesto">
  <header className={styles.hero}><div><span className={styles.eyebrow}>GARCILOGA · PRISMA · HISTORIAL AUTORIZADO</span>
    <h1>Trayectoria de decisiones por perfil de puesto</h1>
    <p>Solo elecciones jugadas y compartidas expresamente, contextualizadas con la posición y competencias actuales. No se crean resultados ficticios.</p>
    <div className={styles.actions}><Link href={root+'?vista=misiones'} prefetch={false}><ArrowLeft size={15}/> Misiones reales</Link><Link href={member.href} prefetch={false}><UserRound size={15}/> Expediente integral</Link></div></div>
    <div className={styles.trust}><ShieldCheck size={23}/><b>Permisos verificados</b><small>Empresa, jerarquía y consentimiento por intento</small></div></header>
  <section className={styles.profile}><span className={styles.avatar}>{initials(member.name)}</span><div><span className={styles.eyebrow}>INTEGRANTE AUTORIZADO</span>
    <h2>{member.name}</h2><p><b>Puesto actual:</b> {member.position??'No declarado'}</p>
    <p><b>Ruta de aprendizaje actual:</b> {member.learningRoute??'Sin configurar'} · <b>Meta:</b> {member.goal??'No declarada'}</p></div>
    <div className={styles.progress}><small>Avance académico</small><b>{member.percent===null?'No disponible':member.percent+'%'}</b></div></section>
  <section className={styles.metrics} aria-label="Recuento de decisiones reales y consentidas">
    {[
      {label:'Intentos consultados',n:portfolio.attempts.length,detail:'Máximo cuatro recientes',Icon:GitBranch},
      {label:'Decisiones jugadas',n:portfolio.totalDecisions,detail:'Sin opciones futuras',Icon:Activity},
      {label:'Efectos registrados',n:portfolio.totalRecordedEffects,detail:'Según el motor PRISMA',Icon:Network},
      {label:'Efectos diferidos',n:portfolio.totalDeferredEffects,detail:'Entre meses narrativos',Icon:CalendarDays},
    ].map(item=><article key={item.label}><item.Icon size={19}/><span>{item.label}</span><strong>{item.n}</strong><small>{item.detail}</small></article>)}
  </section>
  <div className={styles.columns}><section className={styles.panel}><header className={styles.panelHead}><Target size={21}/><div><h3>Competencias verificadas</h3><p>Solo niveles de aprendizaje con tres o más evidencias.</p></div></header>
    {!member.skillAvailable?<p className={styles.empty}>Fuente de evidencias no disponible; no se estiman niveles.</p>:!member.skills.length?
      <p className={styles.empty}>Sin competencias con evidencia suficiente. No se asigna nivel cero por falta de datos.</p>:
      <div className={styles.skills}>{member.skills.slice(0,18).map(skill=><div key={skill.key}><span><b>{skill.name}</b><small>Nivel {skill.level}/4 · {skill.count} evidencias</small></span>
        <div className={styles.meter}><i style={{width:Math.min(100,skill.level/4*100)+'%'}}/></div>
        <small>{expected(skill.expected)?skill.level<skill.expected!?'Brecha formativa frente al objetivo '+skill.expected+'/4':'Nivel esperado '+skill.expected+'/4 alcanzado':'Sin objetivo válido configurado'}</small></div>)}</div>}
    <div className={styles.note}><b>{gaps.length} brechas formativas verificadas</b><span>Una brecha no representa falta de idoneidad, desempeño laboral ni decisión de contratación.</span></div>
    <div className={styles.actions}><Link href={atlas} prefetch={false}>Atlas de evidencias <Network size={15}/></Link>
      <Link href={'/teams/'+encodeURIComponent(organizationId)+'/plans'} prefetch={false}>Planes de desarrollo <BookOpenCheck size={15}/></Link></div>
  </section>
  <section className={styles.panel}><header className={styles.panelHead}><GitBranch size={21}/><div><h3>Intentos compartidos</h3><p>Cada intento se representa separado. No se infiere causalidad entre intentos distintos.</p></div></header>
    {portfolio.attempts.length===0?<p className={styles.empty} role="status">La persona no ha compartido ningún intento con esta organización. No se muestran decisiones privadas ni datos ficticios.</p>:
      <div className={styles.attempts}>{portfolio.attempts.map((a,i)=><button key={a.attemptId} type="button"
        aria-pressed={a.attemptId===attempt?.attemptId}
        className={a.attemptId===attempt?.attemptId?styles.attemptActive:styles.attempt}
        onClick={()=>{setAttemptId(a.attemptId);setNodeId(null);}}>
        <span>{String(i+1).padStart(2,'0')}</span><span><b>Recorrido compartido {i+1}</b><small>{a.decisions} elecciones · {a.months} meses narrativos · {a.deferredEffects} efectos diferidos</small>
        <small>Actualizado {new Date(a.updatedAt).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'})}</small></span><ArrowRight size={15}/></button>)}</div>}
    {portfolio.truncated&&<p className={styles.note}>Hay otros intentos autorizados: se consulta una selección limitada de cuatro para proteger tiempos de lectura.</p>}
    {decision&&<Link className={styles.link} prefetch={false} href={decision}>Abrir el intento en Suite 360 <ArrowRight size={15}/></Link>}
    <p className={styles.foot}><LockKeyhole size={15}/> Si la persona retira la compartición, la siguiente consulta vuelve a comprobarla en la base de datos.</p>
  </section></div>
  {attempt&&snapshot&&<section className={styles.panel}>
    <header className={styles.panelHead}><GitBranch size={21}/><div><h3>Secuencia y consecuencias registradas</h3>
      <p>M01, M02… indican meses de la narrativa, no fechas del calendario. Solo decisiones efectivamente jugadas.</p></div></header>
    {!attempt.nodes.length?<p className={styles.empty}>Este intento no tiene decisiones jugadas aún.</p>:
      <div className={styles.sequence}>{attempt.nodes.map(n=><button type="button" key={n.id} aria-pressed={node?.id===n.id}
        className={node?.id===n.id?styles.nodeActive:styles.node} onClick={()=>setNodeId(n.id)}>
        <span className={styles.nodeBadge}>{n.month}<small>#{n.sequence}</small></span><span><b>{n.title}</b><small>Decisión: {n.choice}</small></span>
        {n.effects>0&&<span className={styles.effectCount}>{n.effects} vínculo(s)</span>}
      </button>)}</div>}
    {node&&<div className={styles.inspector}><span className={styles.eyebrow}>PASO {node.sequence} · {node.month}</span><h4>{node.title}</h4><p><b>Elección registrada:</b> {node.choice}</p>
      {effects.length===0?<p>No se registraron relaciones causales hacia o desde este paso.</p>:
        <div className={styles.connections}>{effects.map(link=><div key={link.from+'|'+link.to}>
          <span>{link.deferred?'Efecto diferido entre meses':'Efecto observado del motor'}</span>
          <b>{nodeMap.get(link.from)?.title??'Decisión anterior'}</b><ArrowRight size={15}/>
          <b>{nodeMap.get(link.to)?.title??'Decisión posterior'}</b>
        </div>)}</div>}</div>}
    <div className={styles.map}><TeamDecisionMap key={attempt.attemptId} snapshot={snapshot}/></div>
    <p className={styles.foot}>Los enlaces de causa corresponden a eventos explícitos del motor, dentro del mismo intento. Las alternativas no elegidas se muestran anónimas, sin atribuirles resultados.</p>
  </section>}
  <div className={styles.warning}><ShieldCheck size={18}/><p>La posición actual da contexto al historial, pero <strong>no certifica que cada capítulo sea específico de esa profesión</strong>. El contenido profesional que permanece en borrador no se publica ni se considera completado. Las métricas formativas no constituyen puntuaciones de desempeño ni evaluación para despido o ascenso.</p></div>
 </div></LocalizedClient>;
}
