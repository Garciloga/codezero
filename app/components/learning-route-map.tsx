'use client';
import {useState,type CSSProperties} from 'react';
import Link from 'next/link';
import type {LearningRouteMap,RouteNodeState} from '../../lib/learning-route-map';
import LocalizedContent from './localization/client';
import {useLanguage} from './localization/provider';
import {useSpatialDrag} from './use-spatial-drag';
const labels:Record<RouteNodeState,string>={completed:'Completado','in-progress':'En progreso',available:'Disponible',locked:'Bloqueado por prerrequisito','pending-review':'Pendiente de evaluación',restricted:'Requiere acceso al programa',unknown:'Avance no disponible'};
const WINDOW_SIZE=8;
export default function LearningRouteMapView({map}:{map:LearningRouteMap}){
 const {t}=useLanguage();
 const [mode,setMode]=useState<'list'|'2d'|'3d'>('list');
 const [groupId,setGroupId]=useState(map.groups[0]?.id??'');
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [page,setPage]=useState(0);
 const [status,setStatus]=useState('all');
 const [zoom,setZoom]=useState(1);
 const [tilt,setTilt]=useState(10);
 const drag=useSpatialDrag({enabled:mode==='3d',value:tilt,min:0,max:20,step:1,initial:10,onChange:setTilt});
 const group=map.groups.find(g=>g.id===groupId)??map.groups[0];
 const filtered=(group?.nodes??[]).filter(n=>status==='all'||n.state===status);
 const lastPage=Math.max(0,Math.ceil(filtered.length/WINDOW_SIZE)-1),currentPage=Math.min(page,lastPage);
 const visible=filtered.slice(currentPage*WINDOW_SIZE,(currentPage+1)*WINDOW_SIZE);
 const nodes=new Map(map.groups.flatMap(g=>g.nodes).map(n=>[n.id,n]));
 const selected=nodes.get(selectedId??'');
 const complete=map.groups.flatMap(g=>g.nodes).filter(n=>n.completed).length;
 const total=nodes.size,unknown=map.groups.some(g=>g.nodes.some(n=>n.state==='unknown'));
 const selectGroup=(id:string)=>{setGroupId(id);setPage(0);setSelectedId(null);};
 return <LocalizedContent><section className="card gx-route-map" aria-labelledby="route-map-title">
  <h2 id="route-map-title">Mapa de aprendizaje</h2><p translate="no">{map.title}</p>
  <p>{map.basis==='reading'?'Los estados muestran lecturas de esta versión; no acreditan competencias ni certificaciones.':'Los estados proceden de lecciones aprobadas, exámenes y revisión humana; enviar una actividad no equivale a aprobarla.'}</p>
  <p>Explorar el mapa no registra progreso. Los requisitos se comprueban de nuevo al abrir o enviar el contenido.</p>
  {unknown?<p role="status">Avance no disponible</p>:<p><progress max={Math.max(total,1)} value={complete} aria-label={t(map.basis==='reading'?'Avance de lectura':'Actividades aprobadas')}/> {complete}/{total} · {map.basis==='reading'?'Lecciones leídas':'Actividades aprobadas'}</p>}
  <div className="gx-route-controls"><div role="group" aria-label="Presentación del mapa"><button type="button" className="btn secondary" aria-pressed={mode==='list'} onClick={()=>setMode('list')}>Lista compacta</button><button type="button" className="btn secondary" aria-pressed={mode==='2d'} onClick={()=>setMode('2d')}>Mapa 2D</button><button type="button" className="btn secondary" aria-pressed={mode==='3d'} onClick={()=>setMode('3d')}>Mapa espacial 3D</button></div>
   <label>Etapa o módulo<select aria-label="Etapa o módulo" value={group?.id??''} onChange={e=>selectGroup(e.target.value)}>{map.groups.map((g,i)=><option key={g.id} value={g.id}>{i+1}. {g.title}</option>)}</select></label>
   <label>Estado de actividad<select aria-label="Estado de actividad" value={status} onChange={e=>{setStatus(e.target.value);setPage(0);setSelectedId(null);}}><option value="all">Todos los estados</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  </div>
  {mode==='3d'&&<div className="gx-route-controls"><p>Arrastra horizontalmente o usa las flechas izquierda y derecha. Inicio restablece la vista. El desplazamiento vertical y el zoom del navegador siguen disponibles.</p><p>Usa zoom e inclinación para explorar. La lista compacta conserva todos los contenidos y requisitos.</p><label>Zoom<input type="range" min="0.75" max="1.25" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label><label>Inclinación<input type="range" min="0" max="20" step="1" value={tilt} onChange={e=>setTilt(Number(e.target.value))}/></label></div>}
  <div className="gx-route-stage" {...drag} tabIndex={mode==='3d'?0:undefined} role="group" aria-label={t('Mapa espacial 3D')} data-mode={mode} style={{'--route-zoom':zoom,'--route-tilt':`${tilt}deg`} as CSSProperties}>
   <h3>{group?.title}</h3><ol className="gx-route-nodes">{visible.map((node,i)=><li key={node.id} data-state={node.state} style={{'--route-depth':`${i%3*8}px`} as CSSProperties}>
    <button type="button" className="gx-route-node" aria-pressed={selected?.id===node.id} aria-controls="route-map-detail" onClick={()=>setSelectedId(node.id)}><span className="gx-route-kind">{node.kind==='exam'?'Evaluación':node.kind==='project'?'Proyecto':'Lección'}</span><strong translate="no">{node.title}</strong><span>{map.basis==='reading'&&node.state==='completed'?'Leída':labels[node.state]}</span></button>
   </li>)}</ol>
  </div>
  {!visible.length&&<p role="status">No hay actividades para este filtro.</p>}
  {filtered.length>WINDOW_SIZE&&<nav className="gx-route-controls" aria-label="Páginas del mapa"><button type="button" className="btn secondary" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Anterior</button><span>{currentPage+1}/{lastPage+1}</span><button type="button" className="btn secondary" disabled={currentPage===lastPage} onClick={()=>setPage(currentPage+1)}>Siguiente</button></nav>}
  <section id="route-map-detail" className="gx-route-detail" aria-live="polite">
   {selected?<><h3 translate="no">{selected.title}</h3><p>{map.basis==='reading'&&selected.state==='completed'?'Leída':labels[selected.state]}</p>
    <h4>Requisitos del contenido</h4>{selected.requires.length?<ul>{selected.requires.map(id=>{const dependency=nodes.get(id);return dependency?<li key={id}><Link prefetch={false} href={dependency.href} translate="no">{dependency.title}</Link> · {map.basis==='reading'&&dependency.state==='completed'?'Leída':labels[dependency.state]}</li>:null;})}</ul>:<p>Sin prerrequisitos registrados.</p>}
    {selected.competencies.length>0&&<><h4>Competencias relacionadas</h4><ul>{selected.competencies.map(name=><li key={name}>{name}</li>)}</ul></>}
    <Link prefetch={false} className="btn" href={selected.href}>Abrir contenido</Link>
   </>:<p>Selecciona una actividad para consultar sus requisitos y abrir el contenido real.</p>}
  </section>
 </section></LocalizedContent>;
}
