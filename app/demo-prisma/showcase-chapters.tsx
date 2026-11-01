import {CHAPTER_RELEASES,runtimeChapter} from '../../lib/detroid/chapter-runtime';
import {advance,choiceEligible,replay,type Command,type Scenario,type Event} from '../../lib/detroid/engine';

/** Read-only fiction built exclusively from immutable reviewed scenario definitions. */
function previewPath(s:Scenario,chapter:number,variant:number){
 let state=replay(s,[]),commands:Command[]=[];
 for(let step=0;step<s.nodes.length&&!state.finished;step++){
  const node=s.nodes.find(n=>n.id===state.node);
  if(!node)break;
  const choices=node.choices.filter(c=>choiceEligible(c,state.metrics));
  if(!choices.length)break;
  const choice=choices[(chapter*7+step*11+variant*13)%choices.length];
  const command:Command={
   requestId:'demo_'+chapter+'_'+variant+'_'+step,node:node.id,choice:choice.id,
   reason:'Recorrido sintético para analizar compromisos, criterios, alternativas y consecuencias.',
   assistance:step===0&&chapter<5?'guided':'independent',confidence:62+(chapter+step)%28
  };
  commands.push(command);
  state=advance(s,state,command);
 }
 return {state,commands};
}
function describeMetrics(event:Event){
 return Object.keys(event.before).filter(k=>event.before[k]!==event.after[k]).map(key=>{
  const value=event.after[key]-event.before[key];
  return key+': '+(value>0?'+':'')+value;
 }).join(' · ')||'Sin cambios numéricos';
}
const tile={background:'rgba(24,48,52,.75)',padding:14,borderRadius:14,border:'1px solid rgba(136,217,187,.2)'} as const;
export function ShowcaseChapterTrees(){
 const released=CHAPTER_RELEASES.filter(c=>c.status==='released');
 const chapters=released.slice(0,19).map(ch=>{
  const scenario=runtimeChapter(ch.scenarioId,ch.version);
  return scenario?{chapter:ch,scenario,result:previewPath(scenario,ch.chapter,0)}:null;
 }).filter((x):x is NonNullable<typeof x>=>x!==null);
 return <section style={{borderRadius:20,padding:'18px 20px',border:'1px solid rgba(149,174,178,.25)',marginBottom:16,background:'#112b2b',color:'#e7fff6'}}>
  <h2 style={{fontSize:21,margin:'0 0 6px'}}>19 capítulos · Árboles completos de demostración</h2>
  <p style={{fontSize:13,color:'#b1d2c7',marginTop:0}}>Cada capítulo muestra sus decisiones, alternativas no elegidas, cambios de métricas y efectos diferidos. Estos recorridos se calculan con los escenarios de PRISMA, pero no son intentos personales certificados.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(265px,1fr))',gap:10,marginBottom:12}}>
   {chapters.map(({chapter,result})=><div key={chapter.chapter} style={{...tile,padding:12}}>
    <small style={{color:'#91ddbd'}}>CAPÍTULO {String(chapter.chapter).padStart(2,'0')}</small>
    <p style={{fontWeight:750,margin:'4px 0 8px'}}>{chapter.title}</p>
    <span style={{color:result.state.finished?'#91e8bc':'#f8d88a',fontSize:12}}>{result.state.events.length} decisiones · {result.state.finished?'Escenario finalizado':'Recorrido parcial'}</span>
   </div>)}
  </div>
  <div style={{display:'grid',gap:10}}>
   {chapters.map(({chapter,scenario,result})=><details key={chapter.chapter} style={tile}>
    <summary style={{cursor:'pointer',fontWeight:800,fontSize:15}}>
     {String(chapter.chapter).padStart(2,'0')} · {chapter.title} · {result.state.events.length} decisiones
    </summary>
    <p style={{color:'#aec9c1',fontSize:12}}>Decisiones del caso ficticio, no desempeño demostrado. Cada ramificación conserva las opciones alternativas.</p>
    <ol style={{listStyle:'none',paddingLeft:16,borderLeft:'2px solid #327362',display:'grid',gap:10}}>
     {result.state.events.map(event=>{
      const node=scenario.nodes.find(n=>n.id===event.node);
      const options=node?.choices??[];
      return <li key={event.requestId} style={{position:'relative',background:'rgba(3,14,18,.45)',borderRadius:12,padding:'10px 12px'}}>
       <div style={{position:'absolute',top:19,left:-20,width:18,borderTop:'2px solid #327362'}}/>
       <span style={{fontSize:11,color:'#89e8c3'}}>DECISIÓN {event.sequence}</span>
       <h3 style={{fontSize:14,fontWeight:700,margin:'4px 0 10px'}}>{node?.title}</h3>
       <div style={{display:'grid',gap:7}}>
        {options.map(option=><div key={option.id} style={{borderRadius:10,padding:'8px 10px',
         border:option.id===event.choice?'1px solid #68dab3':'1px solid #556366',
         background:option.id===event.choice?'rgba(32,107,80,.45)':'rgba(68,78,87,.23)',
         color:option.id===event.choice?'#effff7':'#bac6c6',fontSize:12}}>
         <strong>{option.id===event.choice?'✓ Elegida':'No elegida'}: </strong>{option.label}
        </div>)}
       </div>
       <div style={{fontSize:12,color:'#b2ded1',paddingTop:9}}>Impacto: {describeMetrics(event)}</div>
       {!!event.triggered.length&&<div style={{fontSize:12,color:'#f2cc8b',paddingTop:5}}>Efectos diferidos activados: {event.triggered.length}</div>}
      </li>;
     })}
    </ol>
    <p style={{fontSize:12,margin:0,color:'#a6dfce'}}>Estado final del escenario: {result.state.finished?'Cierre alcanzado':'Aún en desarrollo'}. No equivale a aprobación académica.</p>
   </details>)}
  </div>
 </section>;
}
