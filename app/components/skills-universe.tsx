'use client';
import {useState, type CSSProperties} from 'react';
import Link from 'next/link';
import LocalizedContent from './localization/client';
import {useLanguage} from './localization/provider';
import {useSpatialDrag} from './use-spatial-drag';

export type UniverseSkill={key:string;name:string;level:number;expected:number|null;count:number;label:string;weight:string|null;evidence:{id:string;activity:string;date:string;score:number|null}[];units:{title:string;href:string}[]};

/** CSS perspective: ten semantic buttons, no WebGL context, animation loop or additional queries. */
export default function SkillsUniverse({skills}:{skills:UniverseSkill[]}){
  const {t}=useLanguage();
  const [mode,setMode]=useState<'2d'|'3d'>('2d');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('all');
  const [selection,setSelection]=useState<string|null>(null);
  const [rotation,setRotation]=useState(0);
  const [zoom,setZoom]=useState(1);
  const drag=useSpatialDrag({enabled:mode==='3d',value:rotation,min:-180,max:180,step:5,initial:0,onChange:setRotation});
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const filtered=skills.filter(s=>normalize(t(s.name)).includes(normalize(query))&&(filter==='all'||(filter==='evidence'?s.count>=3:s.expected!==null&&s.level<s.expected)));
  const selected=filtered.find(s=>s.key===selection);
  return <LocalizedContent><section className="card gx-universe" aria-labelledby="skills-universe-heading">
    <h2 id="skills-universe-heading">Skills Universe</h2>
    <p>Explora tu matriz de competencias. La posición espacial es visual; no representa relaciones entre habilidades. Los niveles proceden de la misma evidencia revisada del panel.</p>
    <div className="gx-universe-controls">
      <label>Buscar competencia<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label>Filtrar competencias<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas</option><option value="evidence">Con evidencia suficiente</option><option value="gaps">Brechas con el perfil</option></select></label>
      <div role="group" aria-label="Vista de competencias"><button className="btn secondary" type="button" aria-pressed={mode==='2d'} onClick={()=>setMode('2d')}>Vista 2D</button><button className="btn secondary" type="button" aria-pressed={mode==='3d'} onClick={()=>setMode('3d')}>Vista 3D</button></div>
    </div>
    {mode==='3d'&&<div className="gx-universe-controls"><p>Arrastra horizontalmente o usa las flechas izquierda y derecha. Inicio restablece la vista. El desplazamiento vertical y el zoom del navegador siguen disponibles.</p><p>Usa los controles de giro y zoom. Selecciona una esfera para consultar su evidencia. Puedes volver a la vista 2D en cualquier momento.</p><label>Giro<input type="range" min="-180" max="180" step="5" value={rotation} onChange={e=>setRotation(Number(e.target.value))}/></label><label>Zoom<input type="range" min="0.65" max="1.2" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label><button type="button" className="btn secondary" onClick={()=>{setRotation(0);setZoom(1);}}>Restablecer vista</button></div>}
    <p className="muted">Tamaño: nivel validado 0–4. Color: prioridad del perfil del puesto; sin perfil se muestra neutro. Sin evidencia suficiente no significa falta de habilidad.</p>
    <div className="gx-universe-viewport" data-mode={mode} tabIndex={mode==='3d'?0:undefined} role="group" aria-label={t('Vista de competencias')} {...drag}>
      <ul className="gx-universe-nodes" style={{'--universe-rotation':`${rotation}deg`,'--universe-zoom':zoom} as CSSProperties}>
        {filtered.map(skill=>{
          // Stable coordinates come from the canonical matrix order, not an invented business relation.
          const index=skills.indexOf(skill),angle=index*Math.PI*2/Math.max(skills.length,1);
          return <li key={skill.key} style={{'--node-x':`${Math.round(Math.cos(angle)*125)}px`,'--node-y':`${Math.round(Math.sin(angle)*125)}px`,'--node-z':`${index%2?50:-50}px`,'--node-size':`${64+skill.level*4}px`,'--node-angle':`${-rotation}deg`} as CSSProperties}>
            <button type="button" data-weight={skill.weight??'none'} aria-label={t(skill.name)} title={t(skill.name)} aria-pressed={selected?.key===skill.key} aria-controls="skills-universe-detail" onClick={()=>setSelection(skill.key)}>
              <span>{mode==='3d'?index+1:skill.name}</span><small>{skill.count>=3?`${skill.level}/4`:mode==='3d'?'—':t('Sin evidencia suficiente')}</small>
            </button>
          </li>;
        })}
      </ul>
    </div>
    {mode==='3d'&&<ol className="gx-universe-legend">{skills.map(skill=><li key={skill.key}><button type="button" disabled={!filtered.includes(skill)} onClick={()=>setSelection(skill.key)}>{skill.name}</button></li>)}</ol>}
    {!filtered.length&&<p role="status">Sin competencias para estos filtros.</p>}
    <section id="skills-universe-detail" className="gx-universe-detail" aria-live="polite" aria-atomic="true">
      {selected?<><h3>{selected.name}</h3><p>{selected.label} · {selected.count} evidencias válidas</p><dl><dt>Nivel actual</dt><dd>{selected.count>=3?`${selected.level}/4`:t('Sin evidencia suficiente')}</dd><dt>Nivel objetivo</dt><dd>{selected.expected===null?'Sin perfil':`${selected.expected}/4`}</dd><dt>Brecha</dt><dd>{selected.expected!==null&&selected.count>=3?`${Math.max(0,selected.expected-selected.level)} / 4`:'Datos insuficientes'}</dd></dl>
        <h4>Evidencias y evaluaciones</h4>{selected.evidence.length?<ul>{selected.evidence.map(e=><li key={e.id}><time dateTime={e.date}>{e.date.slice(0,10)}</time> · <span translate="no">{e.activity}</span> · {e.score}/4</li>)}</ul>:<p className="gds-empty-inline">Sin registros para esta competencia.</p>}
        <h4>Acciones para desarrollar la competencia</h4>{selected.units.length?<ul>{selected.units.map(unit=><li key={unit.href}><Link prefetch={false} href={unit.href}>{unit.title}</Link></li>)}</ul>:<p className="gds-empty-inline">Sin actividades relacionadas en el catálogo actual.</p>}
        <p>Consulta las reglas, requisitos y el historial completo en el panel de competencias. Seleccionar una esfera no registra progreso.</p>
      </>:<p>Selecciona una competencia para consultar niveles, evidencia y actividades relacionadas.</p>}
    </section>
  </section></LocalizedContent>;
}
