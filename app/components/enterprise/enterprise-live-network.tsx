"use client";

import LocalizedClient from "../localization/client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {ArrowRight,ChevronDown,ChevronUp,Compass,GitBranch,Layers3,Maximize2,Network,ShieldCheck,Target,UserRound,ZoomIn,ZoomOut} from "lucide-react";
import type {CommandPerson} from "../../../lib/organization-command";
import {buildEnterpriseLiveGraph,type LiveNodeKind} from "../../../lib/enterprise-live-network";
import styles from "./enterprise-live-network.module.css";
import { Button } from "../../ui";

type Props={
 organizationId:string;organizationName:string;
 people:readonly CommandPerson[];teams:readonly {id:string;name:string}[];
 sharedEnabled:boolean;
};
const COLORS:Record<LiveNodeKind,string>={
 organization:"#1a8466",team:"#4c7fb1",person:"#518c6d",skill:"#b48137"
};
export default function EnterpriseLiveNetwork({organizationId,organizationName,people,teams,sharedEnabled}:Props){
 const [zoom,setZoom]=useState(0.85);
 const [selection,setSelection]=useState<string|null>(null);
 const [evidenceOnly,setEvidenceOnly]=useState(false);
 const graph=useMemo(()=>buildEnterpriseLiveGraph(organizationName,people,teams),[organizationName,people,teams]);
 const nodeById=useMemo(()=>new Map(graph.nodes.map(n=>[n.id,n])),[graph.nodes]);
 const selected=nodeById.get(selection??"")??graph.nodes.find(n=>n.kind==="person")??graph.nodes[0];
 const person=selected?.personId?people.find(p=>p.id===selected.personId&&Boolean(p.href)):null;
 const skill=selected?.skillKey?people.flatMap(p=>(p.skills??[]).filter(s=>s.key===selected.skillKey&&s.count>=3&&s.level>=1&&s.level<=4).map(s=>({person:p,skill:s}))).filter(x=>Boolean(x.person.href)):null;
 const edges=evidenceOnly?graph.edges.filter(e=>e.kind==="evidence"):graph.edges;
 const base="/teams/"+encodeURIComponent(organizationId);
 const zoomBy=(n:number)=>setZoom(p=>Math.max(.55,Math.min(1.4,Math.round((p+n)*100)/100)));
 return <LocalizedClient><section className={styles.root} aria-label="Red interactiva de relaciones y evidencias reales">
  <div className={styles.header}><div><span className={styles.eyebrow}>RED OPERATIVA · DATOS REALES</span><h3>Personas, equipos y competencias conectadas</h3>
   <p>Cada nodo se construye con registros autorizados de esta empresa. Las líneas representan <b>jefatura, pertenencia o evidencia formativa revisada</b>, no relaciones causales supuestas.</p></div>
   <span className={styles.pill}><ShieldCheck size={15}/> Alcance autorizado</span></div>
  <div className={styles.metrics}>
   <span><b>{graph.peopleShown}</b> perfiles autorizados</span>
   <span><b>{graph.teamsShown}</b> equipos visibles</span>
   <span><b>{graph.skillsShown}</b> competencias con evidencia</span>
   <span><b>{graph.edges.length}</b> vínculos documentados</span>
  </div>
  {graph.peopleOmitted>0&&<div className={styles.notice} role="status">Para mantener un mapa legible se muestran {graph.peopleShown} perfiles de los autorizados. {graph.peopleOmitted} perfiles adicionales pueden consultarse en el directorio de la Suite 360, usando los filtros de equipo y búsqueda.</div>}
  {graph.peopleShown===0?<div className={styles.empty}><Network size={35}/><h4>Sin relaciones individuales autorizadas para visualizar</h4><p>Este mapa se construye únicamente con expedientes que tu rol puede abrir. No se generan personas ni competencias de ejemplo.</p></div>:
   <div className={styles.layout}>
    <div className={styles.graphArea}>
     <div className={styles.toolbar}>
      <span className={styles.legend}><i className={styles.team}/><small>Equipos</small><i className={styles.person}/><small>Personas</small><i className={styles.skill}/><small>Habilidades</small></span>
      <div className={styles.controls}>
       <button type="button" className={evidenceOnly?styles.active:undefined} aria-pressed={evidenceOnly} onClick={()=>setEvidenceOnly(x=>!x)}><Target size={14}/> Solo evidencias</button>
       <Button variant="secondary" onClick={()=>zoomBy(-.15)} aria-label="Reducir escala"><ZoomOut size={17}/></Button>
       <span aria-live="polite">{Math.round(zoom*100)}%</span>
       <Button variant="secondary" onClick={()=>zoomBy(.15)} aria-label="Ampliar escala"><ZoomIn size={17}/></Button>
       <Button variant="secondary" onClick={()=>setZoom(.85)} aria-label="Restablecer escala"><Maximize2 size={17}/></Button>
      </div>
     </div>
     <div className={styles.viewport} tabIndex={0} role="region" aria-label="Mapa desplazable. Selecciona un nodo para inspeccionar su procedencia.">
      <svg viewBox={"0 0 "+graph.width+" "+graph.height} width={Math.round(graph.width*zoom)} height={Math.round(graph.height*zoom)} aria-label={"Red de "+graph.peopleShown+" personas con "+edges.length+" relaciones documentadas"} role="img">
       <defs><marker id="garciloga-live-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#769688"/></marker></defs>
       {edges.map(e=>{const from=nodeById.get(e.source),to=nodeById.get(e.target);if(!from||!to)return null;
        const x1=from.x+91,y1=from.y,x2=to.x-91,y2=to.y;
        const span=Math.max(24,Math.abs(x2-x1)*.36);
        const d=x2>=x1?"M"+x1+" "+y1+" C"+(x1+span)+" "+y1+" "+(x2-span)+" "+y2+" "+x2+" "+y2
          :"M"+x1+" "+y1+" C"+(x1+65)+" "+y1+" "+(x2-65)+" "+y2+" "+x2+" "+y2;
        return <path key={e.id} d={d} fill="none" className={e.kind==="evidence"?styles.evidenceEdge:e.kind==="membership"?styles.membershipEdge:styles.structureEdge}
          opacity={selected&&(selected.id===e.source||selected.id===e.target)?1:.53} strokeWidth={selected&&(selected.id===e.source||selected.id===e.target)?2.8:1.65} markerEnd="url(#garciloga-live-arrow)"/>;
       })}
       {graph.nodes.map(n=>{const active=selected?.id===n.id;return <g key={n.id} transform={"translate("+(n.x-91)+","+(n.y-33)+")"} role="button" tabIndex={0}
        onClick={()=>setSelection(n.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setSelection(n.id);}}}
        aria-label={n.kind+": "+n.label+". "+n.detail} className={styles.node} aria-pressed={active}>
         <rect x="0" y="0" width="182" height="66" rx="12" fill={active?"#e6f8ed":"#ffffff"} stroke={active?"#12815a":COLORS[n.kind]} strokeWidth={active?3:1.5}/>
         <rect x="0" y="0" width="7" height="66" rx="3" fill={COLORS[n.kind]}/>
         <text x="16" y="24" fill="#183c30" fontSize="13" fontWeight="750">{n.label.length>21?n.label.slice(0,20)+"…":n.label}</text>
         <text x="16" y="44" fill="#566f64" fontSize="10.5">{n.detail.length>28?n.detail.slice(0,27)+"…":n.detail}</text>
         <title>{n.label+" · "+n.detail}</title>
        </g>;})}
      </svg>
     </div>
     <p className={styles.hint}><Compass size={14}/> Usa zoom y desplazamiento para explorar. Las competencias exigen tres o más evidencias revisadas por persona.</p>
    </div>
    <aside className={styles.inspector} aria-label="Detalle del nodo seleccionado">
     <span className={styles.eyebrow}>INSPECTOR DE PROCEDENCIA</span>
     {selected&&<><h4>{selected.label}</h4><span className={styles.type}>{selected.kind==="person"?"Perfil autorizado":selected.kind==="team"?"Equipo visible":selected.kind==="skill"?"Competencia evaluada":"Organización"}</span><p>{selected.detail}</p></>}
     {person&&<><dl><div><dt>Avance académico</dt><dd>{person.percent===null?"Sin datos":person.percent+"%"}</dd></div>
        <div><dt>Ruta de aprendizaje</dt><dd>{person.learningRoute??"Sin ruta declarada"}</dd></div>
        <div><dt>Meta profesional</dt><dd>{person.targetTitle??"Sin meta declarada"}</dd></div></dl>
       <h5>Evidencias revisadas</h5>{(person.skills??[]).filter(x=>x.count>=3&&x.level>=1&&x.level<=4).slice(0,8).map(x=><div className={styles.skillRow} key={x.key}><span>{x.name}</span><b>Nivel {x.level}/4 · {x.count} revisiones</b></div>)}
       {!person.skills?.some(x=>x.count>=3)&&<p className="gds-empty-inline">No hay competencias con evidencia suficiente.</p>}
       {person.href&&<Link href={person.href} prefetch={false} className={styles.link}>Abrir expediente real <ArrowRight size={15}/></Link>}
       <Link href={base+"/suite-360/atlas?"+new URLSearchParams({integrante:person.id})} prefetch={false} className={styles.link}>Ver atlas y evidencias <GitBranch size={15}/></Link>
       {sharedEnabled&&<Link href={"/analytics/prisma/equipo/decisiones?"+new URLSearchParams({empresa:organizationId,integrante:person.id})} prefetch={false} className={styles.link}>Decisiones compartidas <ArrowRight size={15}/></Link>}</>}
     {skill&&<><h5>Perfiles con evidencia documentada</h5>{skill.slice(0,20).map(({person:member,skill:record})=><div className={styles.skillRow} key={member.id}><span>{member.name}</span><b>Nivel {record.level}/4 · {record.count} revisiones</b></div>)}</>}
     {!person&&!skill&&<p>{selected?.kind==="team"?"Selecciona un perfil conectado para abrir su expediente y revisar las evidencias permitidas.":"Los vínculos son registros verificables y no garantizan un resultado de desempeño."}</p>}
     <p className={styles.legal}>No se infiere rendimiento laboral, contratación ni causalidad. Los enlaces vuelven a validar permisos en sus páginas de origen.</p>
    </aside>
   </div>}
 </section></LocalizedClient>;
}
