'use client';
import GlassPanel from '../glass-panel';
import {useState} from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {commandSummary,type OrganizationCommand} from '../../../lib/organization-command';
import {ORGANIZATION_ROLES} from '../../../lib/organization-metrics';
import LocalizedContent from '../localization/client';
import {useLanguage} from '../localization/provider';
const Scene=dynamic(()=>import('./organization-command-scene'),{loading:()=> <LocalizedContent><p role="status">Cargando mapa…</p></LocalizedContent>});
const PAGE_SIZE=24;
export default function OrganizationCommandExplorer({data}:{data:OrganizationCommand}){
 const {t,locale}=useLanguage();
 const [mode,setMode]=useState<'list'|'2d'|'3d'>('list'),[tab,setTab]=useState<'hierarchy'|'teams'>('hierarchy');
 const [query,setQuery]=useState(''),[team,setTeam]=useState(''),[position,setPosition]=useState('');
 const [selected,setSelected]=useState<string|null>(null),[page,setPage]=useState(0);
 const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const filtered=data.people.filter(p=>(!team||p.teamIds.includes(team))&&(!position||p.position===position)&&normalize(p.name+' '+(p.position??'')).includes(normalize(query)));
 const totalPages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)),current=Math.min(page,totalPages-1),shown=filtered.slice(current*PAGE_SIZE,(current+1)*PAGE_SIZE);
 const person=filtered.find(p=>p.id===selected),parent=person?.parentId?data.people.find(p=>p.id===person.parentId):null;
 const personTeams=person?data.teams.filter(g=>person.teamIds.includes(g.id)).map(g=>g.name):[];
 const summary=commandSummary(filtered),teamsUnknown=data.errors.includes('teams')||data.errors.includes('members');
 const resetSelection=()=>{setPage(0);setSelected(null);};
 return <LocalizedContent><GlassPanel className="gx-org-command" aria-labelledby="org-command-title">
  <header><h2 id="org-command-title">Command de la organización</h2><p translate="no">{data.name}</p><p>Solo personas y equipos autorizados. La vista conserva las jefaturas registradas; explorar no modifica la organización.</p></header>
  {data.errors.length>0&&<p role="status" className="gx-command-notice">Hay fuentes no disponibles. Los indicadores afectados permanecen sin valor; recarga para reintentar.</p>}
  {data.people.some(p=>p.cycle)&&<p role="status" className="gx-command-notice">Hay vínculos jerárquicos que requieren revisión. Se conservan los registros y la lista accesible.</p>}
  <form method="get" action={'/teams/'+encodeURIComponent(data.organizationId)+'/organization'} className="gx-command-controls"><label>Periodo de asignaciones<select name="periodo" aria-label="Periodo de asignaciones" defaultValue={data.period}><option value="all">Todo el historial</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option></select></label><button type="submit">Consultar periodo</button></form>
  <p>El periodo filtra asignaciones por fecha de creación. Las competencias usan la evidencia acumulada; no representan desempeño laboral ni proyecciones.</p>
  <div className="gx-command-controls"><label>Buscar persona o puesto<input type="search" value={query} onChange={e=>{setQuery(e.target.value);resetSelection();}}/></label><label>Equipo<select aria-label="Equipo del organigrama" value={team} disabled={teamsUnknown} onChange={e=>{setTeam(e.target.value);resetSelection();}}><option value="">Todos los equipos visibles</option>{data.teams.map(g=><option key={g.id} value={g.id} translate="no">{g.name}</option>)}</select></label><label>Puesto<select aria-label="Puesto del organigrama" value={position} onChange={e=>{setPosition(e.target.value);resetSelection();}}><option value="">Todos los puestos visibles</option>{[...new Set(data.people.map(p=>p.position).filter((p):p is string=>Boolean(p)))].sort().map(p=><option key={p} value={p} translate="no">{p}</option>)}</select></label></div>
  <div className="gx-command-summary"><article><span>Personas del alcance filtrado</span><strong>{summary.people}</strong></article><article><span>Actividades completadas</span><strong>{summary.completed===null?'—':`${summary.completed}/${summary.total}`}</strong></article><article><span>Avance promedio por persona</span><strong>{summary.percent===null?'—':`${summary.percent}%`}</strong><small>{summary.measured??'—'}/{summary.assigned??'—'} con datos</small></article><article><span>Brechas medidas</span><strong>{summary.gaps??'—'}</strong><small>{summary.measuredSkills??'—'} competencias con evidencia suficiente</small></article></div>
  <div className="gx-command-controls" role="group" aria-label="Contenido de Command"><button type="button" aria-pressed={tab==='hierarchy'} onClick={()=>setTab('hierarchy')}>Jerarquía</button><button type="button" aria-pressed={tab==='teams'} onClick={()=>setTab('teams')}>Comparar equipos</button></div>
  {tab==='teams'?<section><h3>Comparación de equipos visibles</h3><p>Una persona puede pertenecer a varios equipos. El promedio considera solo personas con asignaciones y datos disponibles.</p>{teamsUnknown?<p role="status">No pudimos consultar los equipos.</p>:data.teams.length?<div className="gx-command-table" tabIndex={0} role="region" aria-label="Comparación de equipos"><table><thead><tr><th scope="col">Equipo</th><th scope="col">Personas</th><th scope="col">Avance</th><th scope="col">Brechas medidas</th><th scope="col">Detalle</th></tr></thead><tbody>{data.teams.map(g=>{const group=commandSummary(filtered.filter(p=>p.teamIds.includes(g.id)));return <tr key={g.id}><th scope="row" translate="no">{g.name}</th><td>{group.people}</td><td>{group.percent===null?'Sin medición':`${group.percent}%`} · {group.measured??'—'}/{group.assigned??'—'}</td><td>{group.gaps??'—'}</td><td><button type="button" onClick={()=>{setTeam(g.id);resetSelection();setTab('hierarchy');}}>Ver equipo</button></td></tr>;})}</tbody></table></div>:<p>Sin equipos visibles.</p>}</section>:<>
   <div className="gx-command-controls" role="group" aria-label="Vista del organigrama"><button type="button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}>Lista compacta</button><button type="button" aria-pressed={mode==='2d'} onClick={()=>setMode('2d')}>Mapa 2D</button><button type="button" aria-pressed={mode==='3d'} onClick={()=>setMode(CSS.supports('transform-style','preserve-3d')?'3d':'2d')}>Mapa espacial 3D</button></div>
   {mode==='list'?<ol className="gx-command-list">{shown.map(p=><li key={p.id}><button type="button" className="gx-command-person" aria-pressed={selected===p.id} aria-controls="org-command-detail" onClick={()=>setSelected(p.id)}><strong translate="no">{p.name}</strong><span translate="no">{p.position??t(ORGANIZATION_ROLES[p.role])}</span><small>{p.cycle?'Jerarquía por revisar':p.outsideParent?'Responsable fuera del alcance visible':p.parentId?<span>Con jefatura registrada</span>:<span>Sin jefe directo registrado</span>}</small></button></li>)}</ol>:<Scene people={shown} spatial={mode==='3d'} selected={selected} onSelect={setSelected}/>}
   {!filtered.length&&<p role="status">No hay personas para estos filtros.</p>}
   <nav className="gx-command-controls" aria-label="Páginas del organigrama"><button type="button" disabled={current===0} onClick={()=>setPage(current-1)}>Anterior</button><span>{current+1}/{totalPages} · {shown.length}/{filtered.length}</span><button type="button" disabled={current===totalPages-1} onClick={()=>setPage(current+1)}>Siguiente</button></nav>
  </>}
  <section id="org-command-detail" className="gx-command-detail" aria-live="polite">{person?<><h3 translate="no">{person.name}</h3><p translate="no">{person.position??t(ORGANIZATION_ROLES[person.role])}</p><p>{parent?<><span>Reporta a</span>: <span translate="no">{parent.name}</span></>:person.outsideParent?'Responsable fuera del alcance visible':person.cycle?'Jerarquía por revisar':'Sin jefe directo registrado'}</p><p>Equipos: {teamsUnknown?'No disponible':personTeams.length?personTeams.join(' · '):<span>Sin equipo visible</span>}</p><p>Avance: {person.percent===null?'Sin medición':`${person.percent}%`} · {person.completed??'—'}/{person.total??'—'}</p>
   {person.skills===null?<p>Competencias no disponibles</p>:<ul>{person.skills.map(c=><li key={c.key}>{c.name}: {c.count<3?'Evidencia insuficiente':`${c.level}/4`} · <span>Esperado</span>: {c.expected??'—'}</li>)}</ul>}
   {person.href?<Link prefetch={false} href={person.href}>Abrir ficha de aprendizaje</Link>:<p>La ficha adicional no está disponible en tu alcance.</p>}
  </>:<p>Selecciona una persona para consultar sus datos autorizados.</p>}</section>
  <p>Las conexiones muestran únicamente jefaturas registradas entre personas visibles en esta página. Los filtros no cambian la jerarquía ni conceden permisos.</p>
  <p>Consulta actualizada: <time dateTime={data.readAt}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(data.readAt))}</time></p>
 </GlassPanel></LocalizedContent>;
}
