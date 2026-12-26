'use client';

import {useMemo,useState,type CSSProperties} from 'react';
import type {MarianaChapter,MarianaShowcase,MarianaPerspective} from '../../lib/detroid/mariana-showcase';
import { Button } from "../ui";

const panel:CSSProperties={
 border:'1px solid rgba(138,216,188,.28)',borderRadius:18,padding:'18px 20px',
 background:'linear-gradient(145deg,rgba(19,51,50,.97),rgba(10,27,34,.95))',
 color:'#e6fff5',minWidth:0
};
const muted:CSSProperties={fontSize:13,lineHeight:1.55,color:'#b9d3cc'};
const roleLabels:Record<MarianaPerspective,string>={
 individual:'Vista de Mariana',leader:'Vista Team Leader',enterprise:'Vista empresarial'
};
function intensity(count:number,max:number) {
 if(count===0)return '#223a3e';
 const band=Math.max(1,Math.min(4,Math.ceil(count/Math.max(1,max)*4)));
 return ['#223a3e','#246454','#237c61','#269970','#42c28c'][band];
}
function statusLabel(c:MarianaChapter) {
 return c.status==='completed'?'Completado':c.status==='in_progress'?'En curso':'Pendiente';
}
type Point={x:number;y:number};
function positionNodes(chapter:MarianaChapter) {
 const byId=new Map(chapter.nodes.map(n=>[n.id,n]));
 const depths=new Map<string,number>();
 const visiting=new Set<string>();
 function depth(id:string):number {
  if(depths.has(id))return depths.get(id)!;
  if(visiting.has(id))return 0;
  visiting.add(id);
  let max=0;
  for(const [parent,node] of byId) {
   if(parent!==id&&node.choices.some(c=>c.next===id))max=Math.max(max,depth(parent)+1);
  }
  visiting.delete(id);depths.set(id,max);return max;
 }
 chapter.nodes.forEach(n=>depth(n.id));
 const groups=new Map<number,string[]>();
 chapter.nodes.forEach(n=>{
  const d=depths.get(n.id)??0;
  groups.set(d,[...(groups.get(d)??[]),n.id]);
 });
 const maxDepth=Math.max(0,...groups.keys());
 const maxRows=Math.max(1,...[...groups.values()].map(g=>g.length));
 const height=Math.max(410,maxRows*123+85);
 const width=Math.max(950,(maxDepth+1)*258+50);
 const positions=new Map<string,Point>();
 for(const [d,ids] of groups)ids.forEach((id,i)=>
  positions.set(id,{x:28+d*258,y:40+i*123+(height-80-ids.length*123)/2+14}));
 return {positions,width,height};
}
function TreeDiagram({chapter,view}:{chapter:MarianaChapter;view:MarianaPerspective}) {
 const graph=useMemo(()=>positionNodes(chapter),[chapter]);
 const isLeader=view!=='individual';
 return <div>
  <div style={{overflowX:'auto',border:'1px solid #335b58',borderRadius:14,background:'#071b21'}}>
   <svg viewBox={`0 0 ${graph.width} ${graph.height}`}
    width={graph.width} height={graph.height}
    role="img" aria-label={`Árbol de decisiones del capítulo ${chapter.number}, con rutas elegidas y alternativas`}>
    <defs>
     <marker id="mariana-arrow" viewBox="0 0 10 10" refX="9" refY="5"
      markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#85c9b3"/>
     </marker>
    </defs>
    {chapter.nodes.flatMap(node=>node.choices.map(choice=>{
     const a=graph.positions.get(node.id),b=graph.positions.get(choice.next);
     if(!a||!b)return null;
     const chosen=chapter.selected[node.id]===choice.id;
     const active=chapter.visited.includes(node.id);
     const x1=a.x+208,y1=a.y+35,x2=b.x,y2=b.y+35;
     return <path key={node.id+'-'+choice.id}
      d={`M ${x1} ${y1} C ${x1+35} ${y1}, ${x2-35} ${y2}, ${x2} ${y2}`}
      fill="none" stroke={chosen?'#69ecaf':'#6d9697'}
      strokeWidth={chosen?3:1.5}
      strokeDasharray={chosen?undefined:'5 6'}
      opacity={chosen ? 1 : active ? 0.43 : 0.22}
      markerEnd="url(#mariana-arrow)"/>;
    }))}
    {chapter.nodes.flatMap(node=>node.choices.flatMap(choice=>
     choice.deferred.map(target=>{
      const a=graph.positions.get(node.id),b=graph.positions.get(target);
      if(!a||!b)return null;
      const chosen=chapter.selected[node.id]===choice.id;
      return <path key={node.id+'-'+choice.id+'-later-'+target}
       d={`M ${a.x+104} ${a.y+70} Q ${(a.x+b.x)/2+100} ${graph.height-10} ${b.x+104} ${b.y+70}`}
       stroke="#eec37b" strokeWidth={chosen?2:1} strokeDasharray="3 7"
       opacity={chosen ? 0.8 : 0.2} fill="none"/>;
     })))}
    {chapter.nodes.map((node,i)=>{
     const at=graph.positions.get(node.id)!;
     const selected=chapter.visited.includes(node.id);
     const hidden=isLeader&&!selected;
     return <g key={node.id}>
      <rect x={at.x} y={at.y} width="208" height="70" rx="12"
       fill={selected?'#175c49':'#20383d'}
       stroke={selected?'#75e3b3':'#547273'} strokeWidth={selected?2:1}/>
      <text x={at.x+10} y={at.y+17} fontSize="10" fill="#a9ebd0" fontWeight="700">
       {node.terminal?'FINAL':'ESCENARIO '+String(i+1).padStart(2,'0')} · {selected?'RECORRIDO':'ALTERNATIVO'}
      </text>
      <text x={at.x+10} y={at.y+36} fontSize="11" fontWeight="600" fill="#e6fff5">
       {(hidden?'Contenido reservado':node.title).slice(0,32)}
      </text>
      <text x={at.x+10} y={at.y+51} fontSize="11" fill="#c7e0d7">
       {hidden?'':node.title.length>32?node.title.slice(32,62)+'…':''}
      </text>
     </g>;
    })}
   </svg>
  </div>
  <div style={{display:'flex',gap:15,flexWrap:'wrap',marginTop:10,...muted}}>
   <span style={{color:'#82e7b7'}}>━ Ruta recorrida</span>
   <span>┄ Ruta alternativa</span>
   <span style={{color:'#eec37b'}}>┄ Consecuencia diferida</span>
  </div>
 </div>;
}
function PracticeHeatmap({data}:{data:MarianaShowcase}) {
 const max=Math.max(1,...data.heatRows.flatMap(r=>r.values));
 return <div style={{overflowX:'auto'}}>
  <table style={{borderCollapse:'separate',borderSpacing:5,width:'100%',minWidth:600,fontSize:12}}>
   <thead><tr><th scope="col" style={{textAlign:'left',padding:'5px 8px'}}>Área de práctica</th>
    {data.periods.map(m=><th scope="col" key={m} style={{padding:'6px'}}>{m}</th>)}</tr></thead>
   <tbody>{data.heatRows.map(row=><tr key={row.id}>
    <th scope="row" style={{textAlign:'left',fontWeight:600,padding:'8px',color:'#d5eee4'}}>{row.title}</th>
    {row.values.map((value,i)=><td key={i} title={row.title+' · '+data.periods[i]+': '+value+' decisiones de práctica'}
     style={{background:intensity(value,max),color:'#e8fff4',textAlign:'center',borderRadius:7,minWidth:42,height:38,
      fontVariantNumeric:'tabular-nums',border:'1px solid rgba(130,200,180,.2)'}}>{value||'—'}</td>)}
   </tr>)}</tbody>
  </table>
 </div>;
}
function RiskHeatmap({data,selectChapter}:{data:MarianaShowcase;selectChapter:(value:number)=>void}) {
 return <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(75px,1fr))',gap:8,marginTop:14}}>
  {data.chapters.map(c=>{
   const risk=c.riskChange;
   const absolute=Math.abs(risk??0);
   const bg=c.status==='pending'?'#24373d':risk===null?'#33505a':absolute>=15?'#96553c':absolute>=5?'#78603c':'#215c51';
   return <Button variant="secondary" key={c.number} onClick={()=>selectChapter(c.number)} aria-label={`Abrir capítulo ${c.number}, cambio de riesgo ${risk===null?'no disponible':risk}`} style={{border:'1px solid #56897d',borderRadius:10,padding:'10px 7px',
     background:bg,color:'#fff',cursor:'pointer',textAlign:'center',minHeight:66}}>
    <strong style={{display:'block'}}>C{String(c.number).padStart(2,'0')}</strong>
    <small>{c.status==='pending'?'Sin recorrido':risk===null?'Sin métrica':(risk>0?'+':'')+risk+' riesgo'}</small>
   </Button>;
  })}
 </div>;
}
function JourneyOverview({data,selected,onSelect}:{
 data:MarianaShowcase;selected:number;onSelect:(value:number)=>void;
}) {
 return <div style={panel}>
  <h3 style={{fontSize:20,margin:'0 0 6px'}}>Panorama personal · 24 capítulos en 8 etapas</h3>
  <p style={muted}>La conexión horizontal refleja la secuencia formativa; no afirma causalidad entre capítulos. Las relaciones causales reales aparecen dentro del árbol de cada capítulo. Selecciona cualquiera para inspeccionarlo.</p>
  <div style={{overflowX:'auto'}}>
   <div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(175px,1fr))',gap:9,minWidth:1540,padding:'8px 0'}}>
    {data.heatRows.map((stage,i)=><div key={stage.id}>
     <div style={{fontWeight:750,fontSize:12,color:'#92e9c2',minHeight:39}}>
      {String(i+1).padStart(2,'0')} · {stage.title} {i<7?'→':''}
     </div>
     {data.chapters.filter(c=>c.stage===stage.id).map(c=><Button variant="secondary" key={c.number} onClick={()=>onSelect(c.number)} aria-pressed={selected===c.number} style={{display:'block',width:'100%',minHeight:74,marginBottom:8,textAlign:'left',
       cursor:'pointer',padding:10,borderRadius:10,color:'#e7fff5',
       background:c.status==='completed'?'#175846':c.status==='in_progress'?'#725832':'#243d40',
       border:selected===c.number?'2px solid #9af2c9':'1px solid #4a766a'}}>
      <strong style={{fontSize:12}}>C{String(c.number).padStart(2,'0')} · {statusLabel(c)}</strong>
      <span style={{display:'block',fontSize:11,lineHeight:1.4,marginTop:3}}>{c.title}</span>
     </Button>)}
    </div>)}
   </div>
  </div>
 </div>;
}
export default function MarianaViews({data}:{data:MarianaShowcase}) {
 const [view,setView]=useState<MarianaPerspective>('individual');
 const [selected,setSelected]=useState(1);
 const chapter=data.chapters.find(c=>c.number===selected)??data.chapters[0];
 const takeaways:Record<MarianaPerspective,{title:string;intro:string;items:string[]}> = {
  individual:{
   title:'Mi trayectoria · Mariana Vega',
   intro:'Una persona explora cómo cambian sus resultados por las decisiones tomadas y lo que todavía necesita practicar.',
   items:['Revisar las consecuencias de una decisión anterior antes de repetirla.',
    'Abrir un capítulo terminado para comparar rutas que no elegí.',
    'Preparar el caso puente de Customer Support hacia Account Manager sin asumir una promoción.']
  },
  leader:{
   title:'Acompañamiento · Team Leader',
   intro:'Ejemplo de supervisión autorizada: actividad y evidencia compartida de Mariana, sin convertir sus decisiones privadas en una evaluación laboral.',
   items:['Identificar etapas con poca evidencia de práctica, sin etiquetarlas como incompetencia.',
    'Revisar impacto de riesgos y consecuencias observadas; acordar coaching y seguimiento.',
    'Solicitar autorización explícita antes de abrir recorridos individuales compartidos.']
  },
  enterprise:{
   title:'Inteligencia organizacional · Administrador',
   intro:'Perspectiva ilustrativa de cobertura de desarrollo y necesidades formativas. Esta demo contiene una sola persona ficticia, no un equipo real.',
   items:['Observar concentración temporal de prácticas por etapa.',
    'Detectar áreas sin evidencia suficiente y priorizar programas de desarrollo.',
    'Comparar cohortes solo cuando exista autorización, datos suficientes y aislamiento por empresa.']
  }
 };
 const copy=takeaways[view];
 return <section style={{display:'grid',gap:16,marginBottom:16}} aria-label="Panel interactivo de Mariana Vega">
  <div style={panel}>
   <div style={{fontSize:11,letterSpacing:'.12em',fontWeight:800,color:'#92eac2'}}>PRISMA 360 · EXPEDIENTE INTERACTIVO</div>
   <h2 style={{margin:'8px 0',fontSize:23}}>Mariana Vega · Tres perspectivas de evolución</h2>
   <p style={muted}>Cambiar de perspectiva no cambia permisos reales. Todo lo siguiente utiliza recorridos reproducibles y sintéticos del motor PRISMA.</p>
   <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:14}} role="group" aria-label="Seleccionar perspectiva">
    {(['individual','leader','enterprise'] as const).map(key=><Button variant="secondary" key={key} aria-pressed={view===key} onClick={()=>setView(key)} style={{padding:'10px 14px',borderRadius:10,cursor:'pointer',fontWeight:750,
      border:view===key?'1px solid #9af5c6':'1px solid #426b65',
      background:view===key?'#8cf0bf':'#1b3a3d',color:view===key?'#092921':'#e9fff6'}}>
     {roleLabels[key]}
    </Button>)}
   </div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10,marginTop:18}}>
    {[
     ['Capítulos',`${data.completed} / ${data.total}`],
     ['Decisiones simuladas',String(data.totalDecisions)],
     ['Efectos diferidos observados',String(data.totalDeferred)],
     ['Siguiente foco','Caso puente AM']
    ].map(([label,value])=><div key={label} style={{background:'#123339',borderRadius:12,padding:14,border:'1px solid #355e57'}}>
     <div style={{fontSize:12,color:'#add1c6'}}>{label}</div>
     <strong style={{display:'block',fontSize:label==='Siguiente foco'?17:25,marginTop:5}}>{value}</strong>
    </div>)}
   </div>
  </div>
  <JourneyOverview data={data} selected={selected} onSelect={setSelected}/>
  <div style={panel}>
   <h3 style={{fontSize:20,margin:'0 0 6px'}}>{copy.title}</h3>
   <p style={muted}>{copy.intro}</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:10,marginTop:14}}>
    {copy.items.map((item,i)=><div key={item} style={{background:'#14363a',padding:14,border:'1px solid #3d7167',borderRadius:12}}>
     <span style={{fontSize:11,fontWeight:800,color:'#8ae5b9'}}>PRIORIDAD {i+1}</span>
     <p style={{fontSize:13,lineHeight:1.6,margin:'6px 0 0'}}>{item}</p>
    </div>)}
   </div>
  </div>
  <div style={panel}>
   <h3 style={{fontSize:20,margin:'0 0 5px'}}>Mapa de calor · Actividad por área y mes</h3>
   <p style={muted}>Cada celda representa cuántas decisiones sintéticas se practicaron en esa etapa durante el mes ilustrativo. No mide talento, desempeño laboral ni una calificación de competencias.</p>
   <PracticeHeatmap data={data}/>
   <p style={{...muted,marginBottom:0}}>Las zonas oscuras indican ausencia de recorrido en esta demostración, no una brecha de capacidad demostrada.</p>
  </div>
  <div style={panel}>
   <h3 style={{fontSize:20,margin:'0 0 5px'}}>Mapa de calor · Variación de riesgo por capítulo</h3>
   <p style={muted}>Cambios de la métrica de riesgo calculados al reproducir las decisiones del caso. Rojo cálido señala mayor magnitud del cambio, no necesariamente peor rendimiento. Selecciona una tarjeta para abrir su árbol.</p>
   <RiskHeatmap data={data} selectChapter={setSelected}/>
  </div>
  <div style={panel}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'end',gap:12,flexWrap:'wrap'}}>
    <div>
     <h3 style={{fontSize:20,margin:'0 0 5px'}}>Árbol personal de Mariana · Rutas conectadas</h3>
     <p style={{...muted,margin:'0 0 8px'}}>Las líneas sólidas son decisiones recorridas; las punteadas son alternativas del escenario. Los enlaces dorados representan efectos diferidos definidos por el motor.</p>
    </div>
    <label style={{fontSize:12,color:'#c2e2d5',fontWeight:700}}>Seleccionar capítulo
     <select value={selected} onChange={e=>setSelected(Number(e.target.value))}
      style={{display:'block',marginTop:5,maxWidth:'100%',borderRadius:10,padding:'9px 10px',
       color:'#fff',background:'#19423c',border:'1px solid #80bca5'}}>
      {data.chapters.map(c=><option key={c.number} value={c.number}>
       {String(c.number).padStart(2,'0')} · {c.title} · {statusLabel(c)}
      </option>)}
     </select>
    </label>
   </div>
   <p style={{fontSize:12,color:'#a8ebcf',fontWeight:750}}>
    CAPÍTULO {selected} · {chapter.title} · {statusLabel(chapter)} · {chapter.decisions} decisiones
   </p>
   <TreeDiagram key={selected} chapter={chapter} view={view}/>
   <details style={{marginTop:13,background:'#102e31',border:'1px solid #40695f',borderRadius:12,padding:13}}>
    <summary style={{cursor:'pointer',fontWeight:750}}>Ver el historial y los efectos de cada decisión</summary>
    {chapter.events.length?chapter.events.map(event=>{
     const node=chapter.nodes.find(n=>n.id===event.node);
     const choice=node?.choices.find(c=>c.id===event.choice);
     return <div key={event.sequence} style={{padding:'10px 0',borderBottom:'1px solid #34564e'}}>
      <div style={{color:'#a3e8c7',fontSize:12}}>DECISIÓN {event.sequence} · {node?.id}</div>
      <strong style={{fontSize:13}}>{choice?.label??event.choice}</strong>
      <div style={{...muted}}>Efecto observado: {Object.entries(event.delta).map(([k,v])=>k+' '+(v>0?'+':'')+v).join(' · ')||'Sin cambio inmediato'} · {event.deferred} diferidos activados</div>
     </div>;
    }):<p style={muted}>Este capítulo aún no tiene decisiones registradas en el recorrido ficticio.</p>}
   </details>
  </div>
  <p style={{...muted,padding:'0 3px',margin:0}}>
   Alcance de seguridad: esta vista es una maqueta privada del propietario. Un Team Leader real no obtiene acceso automático a razones, alternativas futuras ni intentos personales. La funcionalidad corporativa debe consumir únicamente lecturas expresamente compartidas y autorizadas.
  </p>
 </section>;
}
