'use client';

import LocalizedClient from "../localization/client";
import {useMemo,useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,ArrowRight,BookOpenCheck,BriefcaseBusiness,CheckCheck,Clock3,GitBranch,Minus,Network,Plus,RotateCcw,ShieldCheck,Sparkles,Target} from 'lucide-react';
import type {ProvenanceAtlas,ProvenanceKind,ProvenanceNode,ProvenanceLink} from '../../../lib/enterprise-provenance-atlas';
import EnterpriseImpactPaths from './enterprise-impact-paths';
import styles from './enterprise-provenance-graph.module.css';
import { Button } from "../../ui";

type Props={
  organizationId:string;
  member:{id:string;name:string;position:string|null;href:string};
  atlas:ProvenanceAtlas;
  attempts:{id:string;updatedAt:string}[];
  selectedAttempt:string|null;
};
const LANES:{kind:ProvenanceKind;title:string;description:string}[]=[
  {kind:'plan',title:'Metas declaradas',description:'Planes guardados'},
  {kind:'skill',title:'Competencias',description:'Claves compartidas'},
  {kind:'review',title:'Evidencia revisada',description:'Registros formativos'},
  {kind:'prisma',title:'PRISMA consentido',description:'Decisiones ya tomadas'},
  {kind:'operation',title:'Operación verificada',description:'Mentorías · campañas · proyectos'},
  {kind:'outcome',title:'Resultados auditados',description:'Estados de proceso, no impacto económico'},
];
const SOURCE_LABELS={
  learning_development_plans:'Plan de desarrollo',
  learning_evidence_history:'Historial de evidencias',
  competency_catalog:'Catálogo de competencias',
  prisma_consented_attempt:'Intento compartido',
  suite_growth_checkins:'Seguimiento semanal compartido',
  suite_one_on_ones:'Reunión 1:1 entre participantes',
  suite_enterprise_projects:'Proyecto empresarial asignado',
  suite_enterprise_project_events:'Auditoría del proyecto',
  mentoring_pairs:'Acuerdo de mentoría aceptado',
  suite_mentoring_sessions:'Sesión de mentoría consentida',
  suite_training_campaigns:'Campaña con destinatario declarado',
  suite_training_campaign_results:'Resultado de procesamiento de campaña',
};
const LINK_LABELS={
  declared_goal:'Meta referida a esta competencia',
  reviewed_competency:'Revisión de esa competencia',
  prisma_sequence:'Siguiente elección jugada',
  prisma_chronology:'Secuencia registrada en PRISMA',
  prisma_carry:'Consecuencia observada en el motor PRISMA',
  plan_checkin:'Seguimiento vinculado explícitamente a este plan',
  project_event:'Evento con referencia exacta al proyecto',
  mentoring_session:'Sesión vinculada a acuerdo de mentoría',
  campaign_delivery:'Procesamiento vinculado a campaña y destinatario',
};
const W=1810,CARD_W=246,X=[24,320,616,912,1208,1504],ROW=111,TOP=83;
function layout(nodes:readonly ProvenanceNode[]){
  const byLane=new Map<ProvenanceKind,ProvenanceNode[]>(
    LANES.map(lane=>[lane.kind,nodes.filter(n=>n.kind===lane.kind)]));
  const positions=new Map<string,{x:number;y:number}>();
  LANES.forEach((lane,column)=>{
    byLane.get(lane.kind)!.forEach((node,i)=>positions.set(node.id,{x:X[column],y:TOP+i*ROW}));
  });
  return {positions,height:TOP+Math.max(4,...[...byLane.values()].map(rows=>rows.length))*ROW+30};
}
function connector(from:{x:number;y:number},to:{x:number;y:number}){
  const a={x:from.x+CARD_W/2,y:from.y+38},b={x:to.x+CARD_W/2,y:to.y+38};
  if(Math.abs(a.x-b.x)<10){
    return 'M'+(a.x+100)+' '+a.y+' C'+(a.x+160)+' '+a.y+' '+(b.x+160)+' '+b.y+' '+(b.x+100)+' '+b.y;
  }
  const start=a.x<b.x?a.x+CARD_W/2:a.x-CARD_W/2;
  const end=a.x<b.x?b.x-CARD_W/2:b.x+CARD_W/2;
  const mid=(start+end)/2;
  return 'M'+start+' '+a.y+' C'+mid+' '+a.y+' '+mid+' '+b.y+' '+end+' '+b.y;
}
const SourceStatus=({value,enabled}:{value:'ready'|'unavailable'|'available'|'disabled'|'not_shared'|'restricted';enabled?:boolean})=>
  <LocalizedClient><span className={value==='ready'||value==='available'?styles.ready:styles.muted}>
    {value==='ready'?'Consultada':value==='available'?enabled?'Intento autorizado':'Compartición habilitada':
     value==='disabled'?'Función deshabilitada':value==='restricted'?'No autorizado':value==='not_shared'?'Sin intentos compartidos':'No disponible'}
  </span></LocalizedClient>;
export default function EnterpriseProvenanceGraph({organizationId,member,atlas,attempts,selectedAttempt}:Props){
  const [filter,setFilter]=useState<'all'|'learning'|'prisma'|'operation'|'outcome'>('all');
  const [scale,setScale]=useState(0.85);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const nodes=useMemo(()=>atlas.nodes.filter(n=>
    filter==='all'||(filter==='prisma'?n.kind==='prisma':filter==='operation'?n.kind==='operation':filter==='outcome'?n.kind==='outcome':n.kind!=='prisma'&&n.kind!=='operation'&&n.kind!=='outcome')),[atlas.nodes,filter]);
  const currentId=nodes.some(n=>n.id===selectedId)?selectedId:nodes[0]?.id??null;
  const selected=nodes.find(n=>n.id===currentId)??null;
  const edges=useMemo(()=>{
    const ids=new Set(nodes.map(n=>n.id));
    return atlas.links.filter(link=>ids.has(link.from)&&ids.has(link.to));
  },[atlas.links,nodes]);
  const map=useMemo(()=>layout(nodes),[nodes]);
  const related=edges.filter(edge=>edge.from===currentId||edge.to===currentId);
  const org=encodeURIComponent(organizationId);
  const memberUrl=encodeURIComponent(member.id);
  const shareQuery=new URLSearchParams({empresa:organizationId,integrante:member.id});
  const selectedQuery=selectedAttempt?new URLSearchParams({empresa:organizationId,integrante:member.id,intento:selectedAttempt}):null;
  const chooseAttempt=(id:string|null)=>{
    const query=new URLSearchParams({integrante:member.id});
    if(id)query.set('intento',id);
    return '/teams/'+org+'/suite-360/atlas?'+query.toString();
  };
  const recentOperations=useMemo(()=>atlas.nodes.filter(n=>n.kind==='operation'||n.kind==='outcome')
    .sort((a,b)=>(b.date??'').localeCompare(a.date??'')).slice(0,12),[atlas.nodes]);
  const counts={
    plan:atlas.nodes.filter(n=>n.kind==='plan').length,
    skill:atlas.nodes.filter(n=>n.kind==='skill').length,
    review:atlas.nodes.filter(n=>n.kind==='review').length,
    prisma:atlas.nodes.filter(n=>n.kind==='prisma').length,
    operation:atlas.nodes.filter(n=>n.kind==='operation').length,
    outcome:atlas.nodes.filter(n=>n.kind==='outcome').length,
  };
  return <LocalizedClient><div className={styles.shell}>
    <div className={styles.back}><Link href={'/teams/'+org+'/suite-360'} prefetch={false}><ArrowLeft size={16}/> Suite empresarial 360</Link></div>
    <header className={styles.hero}>
      <div><span className={styles.eyebrow}>GARCILOGA / PRISMA / TRAZABILIDAD REAL</span>
        <h1>Atlas de decisiones y evidencias</h1>
        <p>Trayectoria de <strong>{member.name}</strong>{member.position?' · '+member.position:''}</p>
      </div>
      <span className={styles.security}><ShieldCheck size={15}/> Acceso verificado para este integrante</span>
    </header>
    <section className={styles.intro}><div><h2>Relaciones verificables, no consecuencias inventadas</h2>
      <p>El atlas conecta planes, revisiones, mentorías aceptadas, campañas y proyectos mediante identificadores verificables. Nara propone próximos pasos explicables; únicamente PRISMA expone consecuencias internas que el colaborador decidió compartir.</p>
      </div><Link href={member.href} prefetch={false}>Expediente autorizado <ArrowRight size={15}/></Link></section>
    <div className={styles.stats}>
      <article><span>Planes con metas</span><strong>{atlas.sources.plans==='ready'?counts.plan:'—'}</strong></article>
      <article><span>Competencias relacionadas</span><strong>{counts.skill}</strong></article>
      <article><span>Evidencias revisadas</span><strong>{atlas.sources.evidence==='ready'?counts.review:'—'}</strong></article>
      <article><span>Decisiones de PRISMA compartidas</span><strong>{atlas.sources.prisma==='available'&&selectedAttempt?counts.prisma:'—'}</strong></article>
      <article><span>Eventos operativos visibles</span><strong>{atlas.operational?counts.operation:'—'}</strong></article>
      <article><span>Resultados de proceso auditados</span><strong>{atlas.operational?.projectEvents==='ready'?atlas.verifiedOutcomes??0:'—'}</strong></article>
    </div>
    <section className={styles.sources} aria-label="Fuentes y permisos del atlas">
      <div><span>Planes</span><SourceStatus value={atlas.sources.plans}/></div>
      <div><span>Historial formativo</span><SourceStatus value={atlas.sources.evidence}/></div>
      <div><span>PRISMA</span><SourceStatus value={atlas.sources.prisma} enabled={Boolean(selectedAttempt)}/></div>
      {atlas.operational&&<>
        <div><span>Seguimientos</span><SourceStatus value={atlas.operational.checkins}/></div>
        <div><span>Reuniones 1:1</span><SourceStatus value={atlas.operational.meetings}/></div>
        <div><span>Proyectos</span><SourceStatus value={atlas.operational.projects}/></div>
        <div><span>Eventos de proyectos</span><SourceStatus value={atlas.operational.projectEvents}/></div>
      </>}
      {atlas.continuity&&<>
        <div><span>Acuerdos de mentoría</span><SourceStatus value={atlas.continuity.mentoring}/></div>
        <div><span>Sesiones consentidas</span><SourceStatus value={atlas.continuity.mentoringSessions}/></div>
        <div><span>Campañas autorizadas</span><SourceStatus value={atlas.continuity.campaigns}/></div>
        <div><span>Procesamiento</span><SourceStatus value={atlas.continuity.campaignResults}/></div>
      </>}
    </section>
    <section className={styles.attempts}><div><h2>Intentos de PRISMA compartidos</h2><p>Únicamente aparecen los recorridos autorizados por la persona. El permiso se comprueba nuevamente al abrir cada uno.</p></div>
      {attempts.length?
        <div className={styles.attemptList}>
          <Link className={!selectedAttempt?styles.activeAttempt:''} href={chooseAttempt(null)} prefetch={false}>Sin intento seleccionado</Link>
          {attempts.map((a,i)=><Link href={chooseAttempt(a.id)} prefetch={false} key={a.id} className={selectedAttempt===a.id?styles.activeAttempt:''}>
            Recorrido {i+1} <small>{a.updatedAt.slice(0,10)}</small>
          </Link>)}
        </div>
        :<p role="status" className={styles.empty}>No hay intentos disponibles en esta vista. El árbol académico sigue siendo consultable por separado.</p>}
    </section>
    {atlas.operational&&<section className={styles.operationTrail} aria-label="Hitos operativos verificados">
      <div><h2>Hitos operativos visibles</h2>
        <p>Ordenados por fecha del registro. Selecciona uno para inspeccionar su procedencia en la red.</p>
      </div>
      {recentOperations.length?
        <div className={styles.operationTrailList}>{recentOperations.map(node=>
          <Button variant="secondary" key={node.id} onClick={()=>{setFilter('all');setSelectedId(node.id);}} aria-pressed={currentId===node.id}>
            <time>{node.date?.slice(0,10)??'Sin fecha'}</time>
            <strong>{node.title}</strong>
            <small>{SOURCE_LABELS[node.source]}</small>
            <ArrowRight size={14}/>
          </Button>)}</div>
        :<p role="status" className={styles.empty}>No hay eventos operativos disponibles para esta persona y estos permisos. Las fuentes no disponibles se señalan arriba.</p>}
    </section>}
    {atlas.naraHints&&<section className={styles.naraPanel} aria-label="Nara, recomendaciones contextuales verificables">
      <div className={styles.naraHeader}>
        <span className={styles.naraIcon}><Sparkles size={19}/></span>
        <div><span className={styles.eyebrow}>NARA · CONTEXTO VERIFICABLE</span>
          <h2>Próximos pasos para revisión humana</h2>
          <p>Reglas transparentes basadas exclusivamente en registros autorizados. No son puntuaciones, predicciones ni decisiones automáticas de empleo.</p>
        </div>
      </div>
      {atlas.naraHints.length?
        <div className={styles.naraGrid}>{atlas.naraHints.map(hint=><article key={hint.id}>
          <h3>{hint.title}</h3><p>{hint.detail}</p>
          <div className={styles.naraActions}>
            <Button variant="secondary" onClick={()=>{setFilter('all');setSelectedId(hint.nodeId);}}>Ver registro <Network size={14}/></Button>
            <Link prefetch={false} href={'/teams/'+org+'/'+hint.route}>Abrir módulo <ArrowRight size={14}/></Link>
          </div>
        </article>)}</div>
        :<p className={styles.empty}>No hay una sugerencia verificable con los registros visibles. Nara no inventará acciones por falta de información.</p>}
    </section>}
    <EnterpriseImpactPaths atlas={atlas} selectedId={currentId}
      onSelectNode={id=>{setFilter('all');setSelectedId(id);}}/>
    <section className={styles.diagram} aria-label="Red de procedencia">
      <div className={styles.diagramHead}><div><h2>Red trazable</h2>
        <p>{nodes.length} elementos visibles · {edges.length} vínculos documentados. Las flechas no atribuyen causalidad fuera de PRISMA.</p></div>
        <div className={styles.controls}>
          <div className={styles.filter} role="group" aria-label="Filtrar red">
            {([{value:'all',label:'Todo'},{value:'learning',label:'Formación'},{value:'prisma',label:'PRISMA'},{value:'operation',label:'Operación'},{value:'outcome',label:'Resultados'}] as const).map(x=>
              <Button variant="secondary" key={x.value} onClick={()=>{setFilter(x.value);setSelectedId(null);}} aria-pressed={filter===x.value}>{x.label}</Button>)}
          </div>
          <Button variant="secondary" aria-label="Alejar" onClick={()=>setScale(x=>Math.max(.55,Math.round((x-.15)*100)/100))}><Minus size={16}/></Button>
          <Button variant="secondary" aria-label="Restablecer escala" onClick={()=>setScale(.85)}><RotateCcw size={15}/></Button>
          <Button variant="secondary" aria-label="Acercar" onClick={()=>setScale(x=>Math.min(1.3,Math.round((x+.15)*100)/100))}><Plus size={16}/></Button>
        </div>
      </div>
      <div className={styles.viewport} tabIndex={0} role="region" aria-label="Mapa interactivo desplazable horizontal y verticalmente">
        <div className={styles.scaled} style={{width:Math.round(W*scale),height:Math.round(map.height*scale)}}>
          <div className={styles.world} style={{width:W,height:map.height,transform:'scale('+scale+')'}}>
            {LANES.map((lane,i)=><div className={styles.laneHead} key={lane.kind} style={{left:X[i],top:12,width:CARD_W}}>
              <strong>{lane.title}</strong><small>{lane.description}</small>
            </div>)}
            <svg className={styles.connections} viewBox={'0 0 '+W+' '+map.height} width={W} height={map.height} aria-hidden="true">
              {edges.map((link,i)=>{
                const from=map.positions.get(link.from),to=map.positions.get(link.to);
                if(!from||!to)return null;
                return <path key={i} d={connector(from,to)} fill="none"
                  stroke={link.kind==='prisma_carry'?'var(--accent,#19876a)':'var(--text)'}
                  strokeOpacity={link.kind==='prisma_carry'?0.72:0.18}
                  strokeDasharray={link.kind==='prisma_chronology'?'5 5':undefined}
                  strokeWidth={link.from===currentId||link.to===currentId?2.4:1.5}/>;
              })}
            </svg>
            {nodes.map(n=>{
              const p=map.positions.get(n.id)!;
              return <button type="button" key={n.id} className={styles.node} data-kind={n.kind}
                aria-pressed={n.id===currentId} onClick={()=>setSelectedId(n.id)}
                style={{left:p.x,top:p.y,width:CARD_W}}>
                <span className={styles.nodeType}>{n.kind==='plan'?<BookOpenCheck size={13}/>:n.kind==='skill'?<Target size={13}/>:n.kind==='review'?<CheckCheck size={13}/>:n.kind==='operation'||n.kind==='outcome'?<BriefcaseBusiness size={13}/>:<GitBranch size={13}/>}
                  {n.kind==='plan'?'Plan':n.kind==='skill'?'Competencia':n.kind==='review'?'Evidencia':n.kind==='operation'?'Operación':n.kind==='outcome'?'Resultado de proceso':'Decisión'}</span>
                <strong>{n.title}</strong><small>{n.date?n.date.slice(0,10):n.kind==='prisma'?'Capítulo narrativo':'Fuente registrada'}</small>
              </button>;
            })}
          </div>
        </div>
      </div>
      {!nodes.length&&<p className={styles.empty}>No hay datos autorizados en esta selección. No se genera una red ficticia.</p>}
      <div className={styles.legend}><span><i className={styles.linePlain}/> Meta o revisión de competencia</span>
        <span><i className={styles.lineGreen}/> Relación registrada por PRISMA</span>
        <span><i className={styles.lineDashed}/> Secuencia sin causalidad atribuida</span></div>
    </section>
    <section className={styles.details}><div><h2>Inspección de procedencia</h2>{selected?
      <article className={styles.inspection}><span className={styles.eyebrow}>Origen: {SOURCE_LABELS[selected.source]}</span>
        <h3>{selected.title}</h3><p>{selected.detail}</p>
        {selected.date&&<p><Clock3 size={14}/> Registrado el {selected.date.slice(0,10)}</p>}
        <p><Network size={14}/> {related.length} vínculos visibles con este elemento.</p>
        {related.length>0&&<ul>{related.slice(0,15).map((edge,i)=>{const other=nodes.find(n=>n.id===(edge.from===selected.id?edge.to:edge.from));return <li key={i}>
          <strong>{other?.title??'Otro evento autorizado'}</strong> · {LINK_LABELS[edge.kind]}
        </li>;})}</ul>}
      </article>:<p>Selecciona un elemento para conocer de qué sistema procede y qué vínculos observables tiene.</p>}</div>
      <div className={styles.disclosure}><h3>Límites de interpretación</h3>
        <p>Las metas declaradas no son ascensos, y las revisiones de aprendizaje no son evaluaciones de desempeño laboral. Un seguimiento está vinculado a su plan y un evento a su proyecto por sus identificadores; eso no demuestra que una decisión de PRISMA causara esos resultados.</p>
        <p>El procesamiento de una campaña no demuestra que se haya impartido formación, y el cierre auditado de un proyecto no equivale a resultados financieros. Los meses de PRISMA son capítulos narrativos, no fechas reales.</p>
        {(atlas.truncated.plans||atlas.truncated.evidence||atlas.truncated.prisma||atlas.truncated.operations||atlas.truncated.continuity)&&<p>Vista limitada por rendimiento. Consulta los módulos de origen para ver el historial íntegro que tu cuenta tenga autorizado.</p>}
        <div className={styles.actionRow}>
          <Link href={'/teams/'+org+'/plans'} prefetch={false}>Planes de formación <ArrowRight size={15}/></Link>
          <Link href={'/teams/'+org+'/monthly'} prefetch={false}>Informe mensual <ArrowRight size={15}/></Link>
          <Link href={'/teams/'+org+'/one-on-ones'} prefetch={false}>Reuniones 1:1 <ArrowRight size={15}/></Link>
          <Link href={'/teams/'+org+'/enterprise-projects'} prefetch={false}>Proyectos empresariales <ArrowRight size={15}/></Link>
          <Link href={'/teams/'+org+'/mentoring-sessions'} prefetch={false}>Mentorías <ArrowRight size={15}/></Link>
          <Link href={'/teams/'+org+'/training-campaigns'} prefetch={false}>Campañas formativas <ArrowRight size={15}/></Link>
          {selectedQuery&&<Link href={'/analytics/prisma/equipo/decisiones?'+selectedQuery.toString()} prefetch={false}>Ver mapa original PRISMA <ArrowRight size={15}/></Link>}
          {!selectedQuery&&atlas.sources.prisma==='available'&&<Link href={'/analytics/prisma/equipo/decisiones?'+shareQuery.toString()} prefetch={false}>Ver recorridos compartidos <ArrowRight size={15}/></Link>}
        </div>
      </div>
    </section>
    <footer className={styles.footer}><ShieldCheck size={16}/> Consulta de solo lectura · datos filtrados por organización, permiso y consentimiento · sin recomendaciones automatizadas de empleo.</footer>
  </div></LocalizedClient>;
}
