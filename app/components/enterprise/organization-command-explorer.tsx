'use client';

import GlassPanel from '../glass-panel';
import {useEffect,useState} from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {commandSummary,type OrganizationCommand} from '../../../lib/organization-command';
import {ORGANIZATION_ROLES,initials} from '../../../lib/organization-metrics';
import TalentPersonCard from './talent-person-card';
import EnterpriseIntelligence from './enterprise-intelligence';
import LocalizedContent from '../localization/client';

const Scene=dynamic(()=>import('./organization-command-scene'),{loading:()=> <p role="status">Cargando mapa de talento…</p>});
const PAGE_SIZE=24;
type Mode='list'|'2d'|'3d';
type DetailTab='summary'|'skills'|'career';

export default function OrganizationCommandExplorer({data}:{data:OrganizationCommand}){
 const [mode,setMode]=useState<Mode>('2d');
 const [tab,setTab]=useState<'hierarchy'|'teams'>('hierarchy');
 const [detailTab,setDetailTab]=useState<DetailTab>('summary');
 const [query,setQuery]=useState('');
 const [team,setTeam]=useState('');
 const [position,setPosition]=useState('');
 const [goal,setGoal]=useState('');
 const [selected,setSelected]=useState<string|null>(null);
 const [page,setPage]=useState(0);
 useEffect(()=>{if(window.matchMedia('(max-width: 720px)').matches)setMode('list');},[]);
 const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const filtered=data.people.filter(p=>
  (!team||p.teamIds.includes(team))&&(!position||p.position===position)&&
  (!goal||(goal==='active'?Boolean(p.targetTitle):!p.targetTitle))&&
  normalize(p.name+' '+(p.position??'')+' '+(p.targetTitle??'')).includes(normalize(query))
 );
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
 const current=Math.min(page,pages-1);
 const shown=filtered.slice(current*PAGE_SIZE,(current+1)*PAGE_SIZE);
 const person=filtered.find(p=>p.id===selected)??null;
 const parent=person?.parentId?data.people.find(p=>p.id===person.parentId):null;
 const personTeams=person?data.teams.filter(t=>person.teamIds.includes(t.id)).map(t=>t.name):[];
 const summary=commandSummary(filtered);
 const unknownTeams=data.errors.includes('teams')||data.errors.includes('members');
 const goalCount=filtered.filter(p=>Boolean(p.targetTitle)).length;
 const canEdit=Boolean(person&&person.id!==data.viewerId&&(
  data.viewerRole==='owner'||data.viewerRole==='admin'||
  (['manager','supervisor'].includes(data.viewerRole??'')&&person.parentId===data.viewerId)
 ));
 function reset(){setPage(0);setSelected(null);}
 function selectPerson(id:string){setSelected(id);setDetailTab('summary');}

 return <LocalizedContent><GlassPanel className="gx-org-command gx-talent-map" aria-labelledby="org-command-title">
  <header className="gx-talent-header">
   <div className="gx-talent-brand"><span className="gx-talent-mark" aria-hidden="true">G</span><div>
    <span className="gx-talent-overline">GARCILOGA / ORBIT X</span>
    <h2 id="org-command-title">Mapa de talento</h2>
    <p translate="no">{data.name}</p>
   </div></div>
   <div className="gx-talent-header-actions">
    <span className="gx-talent-label">Vista autorizada</span>
    <Link href={'/teams/'+encodeURIComponent(data.organizationId)+'/people'}>Personas</Link>
   </div>
  </header>

  {data.errors.length>0&&<p className="gx-command-notice" role="status">Algunas fuentes no están disponibles. Los indicadores afectados se muestran sin datos; no se estiman valores.</p>}
  {data.people.some(p=>p.cycle)&&<p className="gx-command-notice" role="status">Hay vínculos jerárquicos que requieren revisión.</p>}

  <div className="gx-talent-stats" aria-label="Resumen del equipo visible">
   <article><span>Personas visibles</span><strong>{summary.people}</strong><small>En tu alcance autorizado</small></article>
   <article><span>Con objetivo profesional</span><strong>{goalCount}</strong><small>Objetivos definidos</small></article>
   <article><span>Avance de aprendizaje</span><strong>{summary.percent===null?'—':summary.percent+'%'}</strong><small>{summary.measured??'—'} con actividades medidas</small></article>
   <article><span>Brechas con evidencia</span><strong>{summary.gaps??'—'}</strong><small>No es evaluación de desempeño</small></article>
  </div>

  {['owner','admin','manager','supervisor'].includes(data.viewerRole??'')&&<EnterpriseIntelligence data={data}/>}

  <div className="gx-talent-toolbar">
   <label className="gx-talent-search">Buscar empleado o puesto
    <input type="search" placeholder="Nombre, puesto o meta profesional…" value={query} onChange={e=>{setQuery(e.target.value);reset();}}/>
   </label>
   <label>Equipo
    <select aria-label="Equipo" value={team} disabled={unknownTeams} onChange={e=>{setTeam(e.target.value);reset();}}>
     <option value="">Todos los equipos visibles</option>
     {data.teams.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}
    </select>
   </label>
   <label>Puesto actual
    <select value={position} onChange={e=>{setPosition(e.target.value);reset();}}>
     <option value="">Todos los puestos</option>
     {[...new Set(data.people.map(p=>p.position).filter((p):p is string=>Boolean(p)))].sort().map(p=><option value={p} key={p} translate="no">{p}</option>)}
    </select>
   </label>
   <label>Desarrollo
    <select value={goal} onChange={e=>{setGoal(e.target.value);reset();}}>
     <option value="">Todos</option><option value="active">Con objetivo</option><option value="none">Sin objetivo</option>
    </select>
   </label>
  </div>

  <div className="gx-talent-subnav">
   <div role="group" aria-label="Contenido del mapa" className="gx-talent-toggle">
    <button type="button" aria-pressed={tab==='hierarchy'} onClick={()=>setTab('hierarchy')}>Organigrama</button>
    <button type="button" aria-pressed={tab==='teams'} onClick={()=>setTab('teams')}>Comparar equipos</button>
   </div>
   {tab==='hierarchy'&&<div role="group" aria-label="Vista del organigrama" className="gx-talent-toggle">
    <button type="button" aria-pressed={mode==='2d'} onClick={()=>setMode('2d')}>Mapa 2D</button>
    <button type="button" aria-pressed={mode==='3d'} onClick={()=>setMode(CSS.supports('transform-style','preserve-3d')?'3d':'2d')}>3D</button>
    <button type="button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}>Lista</button>
   </div>}
  </div>

  <div className="gx-talent-workspace">
   <div className="gx-talent-main">
    {tab==='teams'?
     <section className="gx-talent-table-wrap" tabIndex={0} role="region" aria-label="Comparación de equipos autorizados">
      <table><thead><tr><th>Equipo</th><th>Personas</th><th>Avance de aprendizaje</th><th>Brechas medidas</th><th></th></tr></thead><tbody>
       {data.teams.map(g=>{const visible=filtered.filter(p=>p.teamIds.includes(g.id)),stats=commandSummary(visible);return <tr key={g.id}>
        <th translate="no">{g.name}</th><td>{visible.length}</td><td>{stats.percent===null?'Sin medición':stats.percent+'%'}</td><td>{stats.gaps??'—'}</td>
        <td><button type="button" onClick={()=>{setTeam(g.id);reset();setTab('hierarchy');}}>Explorar</button></td>
       </tr>;})}
      </tbody></table>
      {!data.teams.length&&<p className="gds-empty-inline">Sin equipos disponibles en tu alcance.</p>}
      <p className="gx-talent-footnote">Una persona puede pertenecer a varios equipos. Los promedios solo incluyen datos disponibles.</p>
     </section>:
     <>
      {mode==='list'?<>
       <section className="gx-talent-table-wrap gx-talent-desktop-table" tabIndex={0} role="region" aria-label="Personas del organigrama">
        <table><thead><tr><th>Colaborador</th><th>Puesto actual</th><th>Objetivo profesional</th><th>Aprendizaje</th></tr></thead>
         <tbody>{shown.map(p=><tr key={p.id} className={selected===p.id?'gx-talent-active-row':''}>
          <td><button type="button" className="gx-talent-table-person" onClick={()=>selectPerson(p.id)} aria-controls="org-command-detail" aria-pressed={selected===p.id}><span className="gx-talent-avatar">{initials(p.name)}</span><span translate="no">{p.name}</span></button></td>
          <td translate="no">{p.position??ORGANIZATION_ROLES[p.role]}</td><td translate="no">{p.targetTitle??'Sin objetivo definido'}</td>
          <td>{p.percent===null?'Sin medición':p.percent+'%'}</td>
         </tr>)}</tbody>
        </table>
       </section>
       <div className="gx-talent-mobile-list">
        {shown.map(p=><TalentPersonCard key={p.id} person={p} selected={selected===p.id} onSelect={selectPerson} compact/>)}
       </div>
      </>:<Scene people={shown} spatial={mode==='3d'} selected={selected} onSelect={selectPerson}/>}
      {!filtered.length&&<p role="status" className="gx-talent-empty">No encontramos personas para los filtros seleccionados.</p>}
      <div className="gx-talent-pages" aria-label="Páginas del organigrama">
       <button type="button" disabled={current===0} onClick={()=>{setPage(x=>x-1);setSelected(null);}}>Anterior</button>
       <span>{current+1} de {pages} · {shown.length} de {filtered.length} personas</span>
       <button type="button" disabled={current===pages-1} onClick={()=>{setPage(x=>x+1);setSelected(null);}}>Siguiente</button>
      </div>
      <p className="gx-talent-footnote">Las líneas muestran relaciones de reporte registradas entre las personas visibles en esta página, no ascensos ni promociones.</p>
     </>
    }
   </div>

   <aside className="gx-talent-detail" id="org-command-detail" aria-label="Detalle del empleado" aria-live="polite">
    {person?<>
     <div className="gx-talent-detail-head">
      <span className="gx-talent-avatar gx-talent-avatar-large" aria-hidden="true">{initials(person.name)}</span>
      <div><h3 translate="no">{person.name}</h3><p translate="no">{person.position??ORGANIZATION_ROLES[person.role]}</p><span className="gx-talent-goal-pill">{person.targetTitle?'Objetivo definido':'Sin objetivo definido'}</span></div>
     </div>
     <div className="gx-talent-detail-tabs" role="group" aria-label="Detalle de empleado">
      <button type="button" aria-pressed={detailTab==='summary'} onClick={()=>setDetailTab('summary')}>Resumen</button>
      <button type="button" aria-pressed={detailTab==='skills'} onClick={()=>setDetailTab('skills')}>Competencias</button>
      <button type="button" aria-pressed={detailTab==='career'} onClick={()=>setDetailTab('career')}>Desarrollo</button>
     </div>
     {detailTab==='summary'&&<>
      <div className="gx-talent-position-pair"><div><small>Puesto actual</small><strong translate="no">{person.position??ORGANIZATION_ROLES[person.role]}</strong></div>
       <div><small>Objetivo profesional</small><strong translate="no">{person.targetTitle??'Sin definir'}</strong></div></div>
      <section className="gx-talent-detail-section"><h4>Avance de aprendizaje</h4><strong className="gx-talent-big-percent">{person.percent===null?'—':person.percent+'%'}</strong>
       <progress value={person.percent??0} max={100} aria-label="Avance de actividades asignadas"/>
       <small>{person.completed??'—'} de {person.total??'—'} actividades completadas. No mide preparación para un ascenso.</small>
      </section>
      <section className="gx-talent-detail-section"><h4>Organización</h4>
       <p>Reporta a: <strong translate="no">{parent?.name??(person.outsideParent?'Fuera de tu alcance':'Sin jefe registrado')}</strong></p>
       <p>Equipos: <strong translate="no">{unknownTeams?'No disponibles':personTeams.join(' · ')||'Sin equipo visible'}</strong></p>
      </section>
     </>}
     {detailTab==='skills'&&<section className="gx-talent-detail-section"><h4>Competencias con evidencia</h4>
      {person.skills===null?<p>Las competencias no están disponibles.</p>:person.skills.length?
       <ul className="gx-talent-skills">{person.skills.map(s=><li key={s.key}><span>{s.name}</span><strong>{s.count<3?'Evidencia insuficiente':s.level+'/4'}</strong><small>Esperado: {s.expected??'—'}</small></li>)}</ul>
       :<p className="gds-empty-inline">Aún no hay competencias medidas.</p>}
     </section>}
     {detailTab==='career'&&<section className="gx-talent-detail-section"><h4>Trayectoria profesional</h4>
      <p><strong>Actual:</strong> <span translate="no">{person.position??ORGANIZATION_ROLES[person.role]}</span></p>
      <p><strong>Objetivo:</strong> <span translate="no">{person.targetTitle??'Sin objetivo asignado'}</span></p>
      <p><strong>Ruta formativa asignada:</strong> <span translate="no">{person.learningRoute??'No disponible'}</span></p>
      <p className="gx-talent-footnote">El objetivo profesional no modifica el cargo real. El curso asignado puede ser distinto del objetivo.</p>
      {canEdit&&<form method="post" action="/api/teams/career-target" className="gx-talent-career-form">
       <input type="hidden" name="organization_id" value={data.organizationId}/>
       <input type="hidden" name="user_id" value={person.id}/>
       <label>Puesto actual del empleado
        <input type="text" name="job_title" key={person.id+':job'} defaultValue={person.position??''} minLength={2} maxLength={120} placeholder="Ej. Customer Success" required/>
       </label>
       <label>Objetivo profesional (opcional)
        <input type="text" name="career_target_title" key={person.id+':goal'} defaultValue={person.targetTitle??''} maxLength={120} placeholder="Ej. Account Manager"/>
       </label>
       <button type="submit">Guardar perfil profesional</button>
       <small>El puesto real no cambia de jerarquía. El objetivo es de desarrollo y no autoriza promociones; se auditan los cambios.</small>
      </form>}
     </section>}
     {person.href&&<Link className="gx-talent-detail-link" href={person.href}>Ver ficha y plan de aprendizaje</Link>}
    </>:<div className="gx-talent-detail-placeholder"><span aria-hidden="true" className="gx-talent-placeholder-icon">◎</span>
     <h3>Explora a tu equipo</h3><p>Selecciona una persona para consultar su puesto, objetivo, aprendizaje y competencias autorizadas.</p>
    </div>}
   </aside>
  </div>
  <footer className="gx-talent-footer">
   <form method="get" action={'/teams/'+encodeURIComponent(data.organizationId)+'/organization'}>
    <label>Periodo de asignaciones <select name="periodo" defaultValue={data.period}>
     <option value="all">Todo el historial</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option>
    </select></label><button type="submit">Consultar</button>
   </form>
   <small>Las competencias usan evidencia acumulada. Datos consultados: {new Date(data.readAt).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'})}.</small>
  </footer>
 </GlassPanel></LocalizedContent>;
}
