'use client';

import LocalizedClient from "../localization/client";
import {useMemo,useState} from 'react';
import {ArrowRight,GitBranch,Info,Link2,Route,ShieldCheck} from 'lucide-react';
import type {ProvenanceAtlas} from '../../../lib/enterprise-provenance-atlas';
import {buildEnterpriseImpactPaths,impactTraceExplanation,TRACE_KINDS} from '../../../lib/enterprise-impact-paths';
import styles from './enterprise-impact-paths.module.css';
import { Button } from "../../ui";

type Props={atlas:ProvenanceAtlas;selectedId:string|null;onSelectNode:(id:string)=>void};
const CLASS_NAME={registered_reference:'Referencia documentada',prisma_replay:'Arrastre interno de PRISMA'};
export default function EnterpriseImpactPaths({atlas,selectedId,onSelectNode}:Props){
  const [kind,setKind]=useState<'all'|'registered_reference'|'prisma_replay'>('all');
  const nodes=useMemo(()=>new Map(atlas.nodes.map(node=>[node.id,node])),[atlas.nodes]);
  const anchorIds=useMemo(()=>{
    const valid=new Set<string>(TRACE_KINDS);
    const linked=new Set<string>();
    for(const edge of atlas.links){
      if(!valid.has(edge.kind))continue;
      if(nodes.has(edge.from)&&nodes.has(edge.to)){linked.add(edge.from);linked.add(edge.to);}
    }
    return [...linked].sort((a,b)=>(nodes.get(a)?.title??'').localeCompare(nodes.get(b)?.title??'','es')).slice(0,120);
  },[atlas.links,nodes]);
  const focalId=selectedId&&anchorIds.includes(selectedId)?selectedId:anchorIds[0]??null;
  const result=useMemo(()=>buildEnterpriseImpactPaths(atlas,focalId),[atlas,focalId]);
  const visible=result.traces.filter(t=>kind==='all'||t.traceClass===kind).slice(0,14);
  return <LocalizedClient><section className={styles.section} aria-label="Explorador de rutas de evidencia verificadas">
    <header className={styles.header}>
      <div><span className={styles.eyebrow}><Route size={14}/> GARCILOGA · RUTAS DE PROCEDENCIA</span>
        <h2>¿Qué conexión está documentada?</h2>
        <p>Explora paso a paso las referencias de los sistemas reales. Una ruta demuestra vínculos entre registros; no prueba que la formación haya causado un resultado comercial o laboral.</p>
      </div>
      <span className={styles.readOnly}><ShieldCheck size={15}/> Consulta de solo lectura</span>
    </header>
    <div className={styles.stats}>
      <article><span>Referencias operativas</span><strong>{result.verifiedReferences}</strong><small>Identificadores explícitos</small></article>
      <article><span>Arrastres de PRISMA</span><strong>{result.prismaCarries}</strong><small>Solo intentos compartidos</small></article>
      <article><span>Cierres de proceso</span><strong>{result.auditedProcessResults}</strong><small>No equivalen a impacto económico</small></article>
    </div>
    <div className={styles.controlBar}>
      <label>Registro para seguir su procedencia
        <select value={focalId??''} disabled={!anchorIds.length} onChange={e=>onSelectNode(e.target.value)}>
          {!anchorIds.length&&<option value="">Sin referencias disponibles</option>}
          {anchorIds.map(id=><option key={id} value={id}>{nodes.get(id)?.title??'Registro'} · {nodes.get(id)?.date?.slice(0,10)??'Sin fecha civil'}</option>)}
        </select>
      </label>
      <div className={styles.switches} role="group" aria-label="Filtrar relación documentada">
        {([
          {id:'all',title:'Todas'},
          {id:'registered_reference',title:'Operativas'},
          {id:'prisma_replay',title:'PRISMA'},
        ] as const).map(filter=><Button variant="secondary" key={filter.id} onClick={()=>setKind(filter.id)} aria-pressed={kind===filter.id}>{filter.title}</Button>)}
      </div>
    </div>
    {result.traces.length>0?<div className={styles.trails}>
      {visible.map((trace,i)=><article className={styles.trail} key={trace.key}>
        <div className={styles.trailHeader}><span className={styles.pathNumber}>Ruta {i+1}</span>
          <strong>{CLASS_NAME[trace.traceClass]}</strong><small>{trace.steps} enlace{trace.steps===1?'':'s'}</small></div>
        <div className={styles.steps}>
          {trace.nodeIds.map((id,j)=>{
            const node=nodes.get(id);
            const link=trace.kinds[j];
            return <div key={id+'-'+j} className={styles.step}>
              <Button variant="secondary" onClick={()=>onSelectNode(id)} aria-label={'Inspeccionar '+(node?.title??'evento autorizado')}>
                <span className={styles.nodeType}>{node?.kind==='outcome'?'Cierre auditado':node?.kind==='prisma'?'PRISMA':node?.kind==='plan'?'Plan':node?.kind==='review'?'Evidencia':node?.kind==='skill'?'Competencia':'Registro operativo'}</span>
                <strong>{node?.title??'Registro autorizado'}</strong>
                <small>{node?.date?.slice(0,10)??'Sin fecha de calendario'}</small>
              </Button>
              {link&&<div className={styles.edge}><ArrowRight size={14}/><span>{impactTraceExplanation(link)}</span></div>}
            </div>;
          })}
        </div>
      </article>)}
      {!visible.length&&<p role="status" className={styles.notice}>No hay rutas de este tipo para el registro seleccionado.</p>}
      {result.traces.length>visible.length&&<p className={styles.note}>Se muestran las primeras {visible.length} rutas ordenadas; consulta otro registro para explorar conexiones adicionales.</p>}
    </div>:<div className={styles.empty}><Link2 size={20}/><p>No hay rutas verificadas para esta selección. Es posible que la persona no haya compartido intentos o que los registros no tengan referencias explícitas.</p></div>}
    <div className={styles.disclosures}>
      <div><Info size={17}/><p><strong>Documentado no significa causado.</strong> Las rutas operativas corresponden a claves registradas, como plan → seguimiento y proyecto → evento. Las relaciones internas de PRISMA solo provienen de su motor y no se unen a resultados del trabajo.</p></div>
      {result.incomplete&&<div><GitBranch size={17}/><p>La información puede estar incompleta: fuentes restringidas o no disponibles, o vista limitada por paginación. No se extrapolan enlaces o resultados.</p></div>}
      {result.missingSources.length>0&&<p className={styles.missing}>Fuentes sin cobertura completa: {result.missingSources.join(', ')}.</p>}
    </div>
  </section></LocalizedClient>;
}
