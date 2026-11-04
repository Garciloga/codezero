import {notFound} from 'next/navigation';
import Link from 'next/link';
import {workspaceUser} from '../../lib/workspace-server';
import {workspaceSandboxEnabled,workspaceProductionEnabled} from '../../lib/workspace-sandbox';
import {ownerPrismaShowcaseAllowed} from '../../lib/detroid/private-showcase-access';
import {createAdminSupabase,requireOwner} from '../../lib/admin';
import {personalDetroidSession} from '../../lib/detroid/server';
import {FIRST_CHAPTER} from '../../lib/detroid/campaign';
import {CHAPTER_RELEASES} from '../../lib/detroid/chapter-runtime';
import {ShowcaseChapterTrees,ShowcaseInsights} from './showcase-chapters';
import {ShowcasePortfolio} from './showcase-portfolio';
import MarianaViews from './mariana-views';
import {marianaShowcaseData} from '../../lib/detroid/mariana-showcase';
import {replay,type Command} from '../../lib/detroid/engine';

export const dynamic='force-dynamic';
type AttemptRow={commands:Command[]}|null;
async function getAttempt(id:string,userId:string):Promise<AttemptRow>{
 const {data,error}=await createAdminSupabase().rpc('detroid_attempt_store',{
  p_actor:userId,p_action:'read',p_id:id,p_expected:null,p_attempt:null
 });
 if(error||!data||data.attempt?.ownerId!==userId||!Array.isArray(data.attempt.commands))return null;
 return {commands:data.attempt.commands};
}
const p={padding:'16px 20px',borderRadius:20,border:'1px solid rgba(149,174,178,.25)',
 background:'linear-gradient(155deg,rgba(34,76,74,.3),rgba(13,24,30,.86))'} as const;
const mock=(node:string,choice:string,step:number):Command=>({
 requestId:'qa_preview_'+step,node,choice,
 reason:'Demostración sintética de criterio profesional para visualizar consecuencias y trayectorias.',
 confidence:68+step*3,assistance:'independent'
});
const mockFirst:Command[]=[
 mock('request','promise',1),mock('commitment','expand',2),mock('review','recover',3)
];
const mockRecovery:Command[]=[
 mock('request','investigate',1),mock('findings','ask',2),mock('coordination','scope',3),
 mock('commitment','check',4),mock('review','recover',5)
];
export default async function QaPrismaDemo(){
 const qaPreview=process.env.VERCEL_ENV==='preview'&&
  process.env.VERCEL_GIT_COMMIT_REF==='feat/qa-prisma-cs-am-showcase-20261101'&&
  process.env.CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'&&
  process.env.NEXT_PUBLIC_SUPABASE_URL==='https://lfbviwinvgcydgcpfezp.supabase.co'&&
  workspaceSandboxEnabled();
 const session=await workspaceUser().catch(()=>null);
 const boundDemo=!!session&&workspaceSandboxEnabled()&&
  process.env.CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'&&
  session.user.app_metadata?.garciloga_demo==='prisma_cs_am_showcase_v1';
 let ownerVerified=false;
 if(session&&workspaceProductionEnabled()&&session.profile.role==='owner'){
  try{await requireOwner(session.user.id);ownerVerified=true;}catch{ownerVerified=false;}
 }
 const ownerProduction=ownerPrismaShowcaseAllowed(process.env,session?.profile??null,ownerVerified);
 if(!qaPreview&&!boundDemo&&!ownerProduction)notFound();
 const showcaseVisible=qaPreview||ownerProduction;
 const live=boundDemo?await personalDetroidSession():null;
 const stored=boundDemo?await Promise.all([
  getAttempt('qa_demo_cs_am_ch01_initial',session?.user.id??''),
  getAttempt('qa_demo_cs_am_ch01_recovery',session?.user.id??''),
  live?live.campaign().catch(()=>null):Promise.resolve(null)
 ]):null;
 const initial=stored?.[0]??null,recovery=stored?.[1]??null,progress=stored?.[2]??null;
 const example=!boundDemo;
 const first=initial?replay(FIRST_CHAPTER,initial.commands):example?replay(FIRST_CHAPTER,mockFirst):null;
 const recovered=recovery?replay(FIRST_CHAPTER,recovery.commands):example?replay(FIRST_CHAPTER,mockRecovery):null;
 const finished=progress?.chapters.filter(c=>c.completed).length??(example?19:0);
 const total=progress?.chapters.length??CHAPTER_RELEASES.length;
 const percentage=Math.round(finished/total*1000)/10;
 return <main style={{maxWidth:1160,margin:'0 auto',padding:'30px 18px 80px',color:'#effbf7',fontFamily:'inherit'}}>
  <header style={{...p,padding:'28px',marginBottom:16,background:'linear-gradient(120deg,#163c39,#11252b 65%,#142126)'}}>
   <small style={{color:'#a0f2d3',letterSpacing:'.12em',fontWeight:800}}>GARCILOGA · PRISMA · DEMOSTRACIÓN PRIVADA</small>
   <h1 style={{fontSize:'clamp(27px,4vw,43px)',lineHeight:1.1,margin:'12px 0'}}>Mariana Vega <span style={{fontSize:15,color:'#a0f2d3'}}>DEMO · DATOS SINTÉTICOS</span></h1>
   <p style={{maxWidth:720,color:'#c3d9d5'}}>Comenzó como Customer Support. Sus decisiones y correcciones muestran señales para explorar Account Manager, sin representar una promoción ni una evaluación de empleabilidad.</p>
   <div style={{display:'flex',gap:12,flexWrap:'wrap',marginTop:16}}>
    <span style={{background:'#234f49',borderRadius:999,padding:'8px 14px'}}>Puesto actual: Customer Support</span>
    <span style={{background:'#234f49',borderRadius:999,padding:'8px 14px'}}>Exploración: Account Manager</span>
    <span style={{background:'#573e23',borderRadius:999,padding:'8px 14px'}}>Datos sintéticos · No certificable</span>
   </div>
  </header>
  <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(215px,1fr))',gap:12,marginBottom:16}}>
   {[
    ['Progreso PRISMA',String(percentage)+'%',progress?'Leído de intentos en QA':'Simulado para revisión visual'],
    ['Capítulos completados',finished+' / '+total,'19 capítulos ≈ 80% objetivo'],
    ['Catálogo disponible','24 / 24',ownerProduction?'Vista privada del propietario':'Todos los árboles consultables en QA'],
    ['Casos del capítulo inicial',String(Number(!!first)+Number(!!recovered)),'Ruta con error y recuperación']
   ].map(([name,value,note])=><article key={name} style={p}>
     <div style={{fontSize:13,color:'#bdd0cd'}}>{name}</div><div style={{fontSize:30,fontWeight:850,margin:'5px 0'}}>{value}</div>
     <small style={{color:'#9eb9b4'}}>{note}</small>
    </article>)}
  </section>
  {showcaseVisible&&<MarianaViews data={marianaShowcaseData()}/>}
  {showcaseVisible&&<ShowcaseInsights/>}
  <section style={{...p,marginBottom:16}}>
   <h2 style={{fontSize:21,margin:'0 0 6px'}}>Árbol de decisiones · Cliente en riesgo</h2>
   <p style={{fontSize:13,color:'#acc2bf'}}>Cuando existe la cuenta, las decisiones se reconstruyen desde sus comandos guardados en QA. Antes de provisionarla, se muestran rutas ficticias del motor y alternativas no elegidas.</p>
   {!first?<p style={{color:'#ffd398'}}>Aún no hay un recorrido sembrado en la base QA. Ejecuta el generador autorizado y recarga.</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(265px,1fr))',gap:12}}>
    {[
     {title:'Primer recorrido: error y consecuencias',state:first},
     {title:'Segundo recorrido: recuperación',state:recovered}
    ].map(item=><div key={item.title} style={{padding:14,border:'1px solid #315f57',borderRadius:14}}>
     <h3 style={{fontSize:15,marginTop:0}}>{item.title}</h3>
     {!item.state?<p>Reevaluación pendiente</p>:<ol style={{listStyle:'none',padding:0,margin:0}}>
      {item.state.events.map(event=>{
       const node=FIRST_CHAPTER.nodes.find(n=>n.id===event.node);
       const choice=node?.choices.find(c=>c.id===event.choice);
       const alternatives=(node?.choices??[]).filter(c=>c.id!==event.choice);
       const differences=Object.keys(event.after).filter(k=>event.after[k]!==event.before[k]);
       return <li key={event.requestId} style={{padding:'12px 0',borderBottom:'1px solid #31534c'}}>
        <div style={{fontSize:12,color:'#8aecc2'}}>DECISIÓN {event.sequence}</div>
        <strong style={{display:'block',fontSize:13}}>{choice?.label??event.choice}</strong>
        <div style={{color:'#c0dad3',fontSize:12,marginTop:4}}>Impacto: {differences.map(k=>k+' '+(event.after[k]-event.before[k]>0?'+':'')+(event.after[k]-event.before[k])).join(' · ')||'Sin cambio inmediato'}</div>
        {!!event.triggered.length&&<div style={{fontSize:12,color:'#ffcc8b',marginTop:4}}>Consecuencia diferida activada ({event.triggered.length})</div>}
        <details style={{fontSize:12,marginTop:6}}><summary style={{cursor:'pointer',color:'#95d4c0'}}>Alternativas no elegidas ({alternatives.length})</summary>
         {alternatives.map(c=><p key={c.id} style={{color:'#b2b9ba'}}>{c.label}</p>)}
        </details>
       </li>
      })}
     </ol>}
    </div>)}
   </div>}
   <p style={{marginBottom:0,fontSize:12,color:'#aec7c1'}}>La ruta contiene consecuencias inmediatas y diferidas, vinculadas a la decisión causante. No se muestran respuestas futuras de intentos activos.</p>
  </section>
  {showcaseVisible&&<ShowcaseChapterTrees/>}
  {showcaseVisible&&<ShowcasePortfolio/>}
  <section style={{...p,marginBottom:16}}>
   <h2 style={{fontSize:21,marginTop:0}}>Lectura de competencias · Hipótesis de desarrollo</h2>
   <p>Se observan en los casos de ejemplo habilidades transferibles de investigación de necesidades, coordinación y recuperación de situaciones complejas. Para recomendar una transición real faltan casos distintos, evaluación humana de entregables y suficiente cobertura por competencia.</p>
   <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
    <span style={{background:'#23584d',borderRadius:12,padding:'9px 12px'}}>Fortaleza exploratoria: relación con cliente</span>
    <span style={{background:'#695326',borderRadius:12,padding:'9px 12px'}}>A reforzar: negociación y forecast</span>
    <span style={{background:'#385166',borderRadius:12,padding:'9px 12px'}}>Siguiente paso: caso puente AM</span>
   </div>
  </section>
  {boundDemo?<nav style={{display:'flex',flexWrap:'wrap',gap:12}}>
   <Link href="/detroid" style={{padding:'12px 18px',borderRadius:14,background:'#80e8bd',color:'#092925',fontWeight:750}}>Abrir PRISMA autenticado</Link>
   <Link href="/analytics/prisma" style={{padding:'12px 18px',borderRadius:14,border:'1px solid #6daf9b',color:'#d8fff1'}}>Ver analíticas de la cuenta</Link>
  </nav>:<p style={{color:'#b8d8c9',fontSize:13}}>{ownerProduction?'Vista privada: esta simulación no crea una cuenta Mariana ni altera datos de usuarios o certificaciones.':'Modo de observación visual: para navegar PRISMA como Mariana y consultar registros persistidos es necesario provisionar su cuenta de Supabase QA de forma segura.'}</p>}
  <p style={{color:'#a4bdb7',fontSize:12,marginTop:16}}>{ownerProduction?'Acceso exclusivo de la cuenta propietaria autenticada. Ningún cliente ni administrador sin el rol propietario puede consultar esta ruta. Todo el expediente es sintético, sin emisiones ni alteraciones académicas.':'Esta página está limitada al laboratorio QA. Cuando existe la cuenta QA, los intentos se leen desde la base; sin ella, el árbol utiliza recorridos sintéticos calculados por el motor. Los meses, trabajos y certificados son composiciones de demostración y no sustituyen los procesos académicos.'}</p>
 </main>;
}
