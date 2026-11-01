import {CHAPTER_RELEASES,runtimeChapter} from '../../lib/detroid/chapter-runtime';
import {advance,choiceEligible,replay,type Command,type Scenario,type Event,type Metrics} from '../../lib/detroid/engine';

/** This preview is intentionally synthetic. It never writes user attempts or awards. */
const DONE=19;
function previewPath(s:Scenario,chapter:number){
 let state=replay(s,[]),commands:Command[]=[];
 const max=chapter<=DONE?s.nodes.length:chapter===20?1:0;
 for(let step=0;step<max&&!state.finished;step++){
  const node=s.nodes.find(n=>n.id===state.node);
  if(!node)throw Error('QA_PREVIEW_NODE_MISSING');
  const choices=node.choices.filter(c=>choiceEligible(c,state.metrics));
  if(!choices.length)throw Error('QA_PREVIEW_NO_ELIGIBLE_CHOICE');
  const choice=choices[(chapter*7+step*11)%choices.length];
  const cmd:Command={
   requestId:'demo_'+chapter+'_'+step,node:node.id,choice:choice.id,
   reason:'Recorrido sintético: contraste de riesgos, necesidades, alternativas y efectos.',
   confidence:62+(chapter+step)%28,assistance:step===0&&chapter<5?'guided':'independent'
  };
  commands.push(cmd);
  state=advance(s,state,cmd);
 }
 if(chapter<=DONE&&!state.finished)throw Error('QA_PREVIEW_COMPLETION_MISMATCH_'+chapter);
 if(chapter===20&&state.finished)throw Error('QA_PREVIEW_PROGRESS_MISMATCH');
 return {state,commands};
}
export function showcaseChapters(){
 return CHAPTER_RELEASES.filter(c=>c.status==='released').map(ch=>{
  const scenario=runtimeChapter(ch.scenarioId,ch.version);
  if(!scenario)throw Error('QA_PREVIEW_SCENARIO_MISSING_'+ch.chapter);
  return {release:ch,scenario,...previewPath(scenario,ch.chapter)};
 });
}
function numbers(delta:Metrics){
 return Object.entries(delta).filter(([,v])=>v!==0).map(([k,v])=>k+' '+(v>0?'+':'')+v).join(' · ')||'Sin cambio';
}
function describeMetrics(event:Event){
 const delta:Metrics={};
 for(const [key,value] of Object.entries(event.after))delta[key]=value-event.before[key];
 return numbers(delta);
}
const tile={background:'rgba(24,48,52,.75)',padding:14,borderRadius:14,border:'1px solid rgba(136,217,187,.2)'} as const;
const detail={fontSize:12,color:'#b7d2ca',margin:'6px 0 0'} as const;
export function ShowcaseInsights(){
 const chapters=showcaseChapters();
 const completed=chapters.filter(c=>c.release.chapter<=DONE);
 const totalChoices=completed.reduce((sum,c)=>sum+c.state.events.length,0);
 const delayed=completed.reduce((sum,c)=>sum+c.state.events.reduce((n,e)=>n+e.triggered.length,0),0);
 const options=completed.reduce((sum,c)=>sum+c.state.events.reduce((n,e)=>n+(c.scenario.nodes.find(s=>s.id===e.node)?.choices.length??0),0),0);
 const months=[
  {name:'Abr',start:1,end:3,focus:'Fundamentos de soporte'},
  {name:'May',start:4,end:6,focus:'Diagnóstico y evidencia'},
  {name:'Jun',start:7,end:9,focus:'Manejo de incidentes'},
  {name:'Jul',start:10,end:12,focus:'Coordinación entre equipos'},
  {name:'Ago',start:13,end:15,focus:'Relación con el cliente'},
  {name:'Sep',start:16,end:18,focus:'Negociación y adopción'},
  {name:'Oct',start:19,end:19,focus:'Exploración de Account Management'}
 ];
 return <section style={{...tile,marginBottom:16,padding:'18px 20px',background:'#102c2a',color:'#e6fff6'}}>
  <h2 style={{fontSize:21,margin:'0 0 5px'}}>Analítica de las decisiones simuladas</h2>
  <p style={detail}>Cifras reproducibles con los 24 escenarios reales del motor. Son datos ficticios, no un historial académico de una persona.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(165px,1fr))',gap:9,marginTop:16}}>
   {[
    ['Capítulos finalizados','19 / 24'],
    ['Decisiones recorridas',String(totalChoices)],
    ['Alternativas evaluables',String(options)],
    ['Consecuencias diferidas',String(delayed)]
   ].map(([name,value])=><div key={name} style={{...tile,padding:12}}>
    <div style={{fontSize:12,color:'#b8d6cd'}}>{name}</div>
    <strong style={{fontSize:25,fontVariantNumeric:'tabular-nums'}}>{value}</strong>
   </div>)}
  </div>
  <h3 style={{fontSize:17,margin:'22px 0 4px'}}>Evolución ilustrativa en siete meses</h3>
  <p style={detail}>Los meses son una distribución narrativa de los capítulos; no se han alterado fechas de registro ni fabricado evaluaciones.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8,marginTop:12}}>
   {months.map(m=>{
    const cases=completed.filter(c=>c.release.chapter>=m.start&&c.release.chapter<=m.end);
    const decisions=cases.reduce((sum,c)=>sum+c.state.events.length,0);
    const triggered=cases.reduce((sum,c)=>sum+c.state.events.reduce((n,e)=>n+e.triggered.length,0),0);
    return <div key={m.name} style={{...tile,padding:12}}>
     <div style={{color:'#9af2ce',fontWeight:800}}>{m.name}</div>
     <div style={{fontSize:24,fontWeight:850,margin:'6px 0'}}>{cases.length} <span style={{fontSize:11,fontWeight:500}}>capítulos</span></div>
     <div style={{fontSize:12,color:'#c8dfd7'}}>{decisions} decisiones</div>
     <div style={{fontSize:12,color:'#e8ca9e'}}>{triggered} efectos diferidos</div>
     <p style={{fontSize:11,color:'#b7d2ca',marginBottom:0}}>{m.focus}</p>
    </div>;
   })}
  </div>
 </section>;
}
export function ShowcaseChapterTrees(){
 const chapters=showcaseChapters();
 return <section style={{borderRadius:20,padding:'18px 20px',border:'1px solid rgba(149,174,178,.25)',marginBottom:16,background:'#112b2b',color:'#e7fff6'}}>
  <h2 style={{fontSize:21,margin:'0 0 6px'}}>Árbol de decisiones · Los 24 capítulos disponibles</h2>
  <p style={{fontSize:13,color:'#b1d2c7',marginTop:0}}>Explora todos los nodos, rutas alternativas y consecuencias futuras. El avance ficticio se limita a 19 capítulos completos; el 20 está iniciado y los cuatro restantes aún no tienen respuestas.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(225px,1fr))',gap:10,marginBottom:12}}>
   {chapters.map(({release,scenario,state})=>{
    const completed=release.chapter<=DONE;
    return <div key={release.chapter} style={{...tile,padding:12}}>
     <small style={{color:completed?'#91ddbd':'#ffda9e'}}>CAPÍTULO {String(release.chapter).padStart(2,'0')} · {completed?'COMPLETADO':release.chapter===20?'EN CURSO':'PENDIENTE'}</small>
     <p style={{fontWeight:750,margin:'4px 0 8px',fontSize:13}}>{release.title}</p>
     <div style={{color:'#c8ddda',fontSize:12}}>{scenario.nodes.length} nodos · {state.events.length} decisiones simuladas</div>
    </div>;
   })}
  </div>
  <div style={{display:'grid',gap:10}}>
   {chapters.map(({release,scenario,state})=>{
    const selected=new Map(state.events.map(e=>[e.node,e.choice]));
    return <details key={release.chapter} style={tile}>
     <summary style={{cursor:'pointer',fontWeight:800,fontSize:15}}>
      {String(release.chapter).padStart(2,'0')} · {release.title} · {scenario.nodes.length} nodos
     </summary>
     <p style={detail}>Ruta recorrida en verde; ramas disponibles pero no elegidas en gris. Cada opción enlaza con el siguiente nodo, incluidas consecuencias aplazadas. Todo es ficticio.</p>
     <div style={{display:'grid',gap:9,marginTop:14}}>
      {scenario.nodes.map((node,i)=>{
       const visited=selected.has(node.id);
       const selectedChoice=selected.get(node.id);
       return <div key={node.id} style={{padding:12,borderRadius:12,
        border:visited?'1px solid #52bf99':'1px solid #4b6967',
        background:visited?'rgba(24,84,68,.28)':'rgba(5,17,23,.43)'}}>
        <div style={{fontSize:11,color:visited?'#93ecc5':'#a8c2c0'}}>
         NODO {String(i+1).padStart(2,'0')} · {node.id} · {node.terminal?'FINAL':visited?'VISITADO':'NO VISITADO'}
        </div>
        <h3 style={{fontSize:13,margin:'5px 0 9px',fontWeight:700}}>{node.title}</h3>
        <div style={{display:'grid',gap:6}}>
         {node.choices.map(c=><div key={c.id} style={{padding:'9px 10px',borderRadius:9,fontSize:12,
          background:selectedChoice===c.id?'rgba(33,121,87,.38)':'rgba(89,110,117,.16)',
          border:selectedChoice===c.id?'1px solid #75dabb':'1px solid #536869'}}>
          <div style={{color:selectedChoice===c.id?'#aaf3d2':'#c6d4d1',fontWeight:700}}>
           {selectedChoice===c.id?'✓ Decisión tomada':'○ Ruta alternativa'} → {c.next}
          </div>
          <div style={{marginTop:3}}>{c.label}</div>
          <div style={{fontSize:11,color:'#adcbc3',marginTop:5}}>Impacto inmediato previsto: {numbers(c.delta)}</div>
          {!!c.later?.length&&<div style={{fontSize:11,color:'#efc893',marginTop:5}}>
           Consecuencia futura: {c.later.map(e=>'al llegar a '+e.at+' ('+numbers(e.delta)+')').join(' · ')}
          </div>}
          {!!c.minimumMetrics&&<div style={{fontSize:11,color:'#b4c9f2',marginTop:5}}>
           Requiere: {Object.entries(c.minimumMetrics).map(([k,v])=>k+' ≥ '+v).join(' · ')}
          </div>}
         </div>)}
        </div>
        {visited&&state.events.filter(e=>e.node===node.id).map(e=><p key={e.requestId} style={{fontSize:12,color:'#b0e5d1',margin:'9px 0 0'}}>
         Resultado de la ruta elegida: {describeMetrics(e)}
         {e.triggered.length?' · '+e.triggered.length+' consecuencia(s) diferida(s) activadas':''}
        </p>)}
       </div>;
      })}
     </div>
     <p style={{...detail,marginTop:12}}>Estado del caso: {release.chapter<=DONE?'Finalizado en el recorrido sintético':release.chapter===20?'Caso iniciado':'Aún no iniciado'}. No representa evaluación ni certificación.</p>
    </details>;
   })}
  </div>
 </section>;
}
