import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import {QA_MODULES} from '../../../lib/qa-master/catalog.mjs';
import {CRITICAL_JOURNEYS} from '../../../lib/qa-master/critical-journeys.mjs';
import routeBaseline from '../../../qa/baselines/next-routes-20261101.json';

export const dynamic='force-dynamic';
type QAModule={id:string;title:string;unit:readonly string[];journeys:readonly {path:string}[]};
const modules:readonly QAModule[]=QA_MODULES;
const previewOnly=()=>process.env.VERCEL_ENV==='preview'&&process.env.CODEZERO_ENVIRONMENT==='sandbox';

async function workflowReady(token:string|undefined){
 if(!token)return false;
 // GitHub Actions cannot dispatch a workflow that is not registered on main.
 // Do not show an actionable button just because a token exists.
 try{
  const res=await fetch('https://api.github.com/repos/Garciloga/codezero/actions/workflows/nara-qa-master-browser.yml',{
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
   cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if(!res.ok)return false;
  const workflow=await res.json();
  return workflow.path==='.github/workflows/nara-qa-master-browser.yml'&&workflow.state==='active';
 }catch{return false;}
}

async function latestWorkflowRun(token:string|undefined){
 if(!token)return null;
 // Display only metadata. A successful runner is not an E2E certification.
 try{
  const response=await fetch('https://api.github.com/repos/Garciloga/codezero/actions/workflows/nara-qa-master-browser.yml/runs?branch=feat%2Fnara-qa-master-modular-certification-20261031&per_page=1',{
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
   cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if(!response.ok)return null;
  const body=await response.json(),run=body?.workflow_runs?.[0];
  if(!Number.isSafeInteger(run?.id)||run.id<=0||
     !/^[a-f0-9]{40}$/i.test(run?.head_sha??'')||
     run?.head_branch!=='feat/nara-qa-master-modular-certification-20261031')return null;
  const status=['queued','requested','waiting','in_progress','completed'].includes(run.status)?run.status:'unknown';
  const conclusion=['success','failure','cancelled','skipped','timed_out','action_required','neutral'].includes(run.conclusion)?run.conclusion:null;
  let runnerUnavailable=false;
  if(status==='completed'&&conclusion==='failure'){
   try{
    const jobsResponse=await fetch('https://api.github.com/repos/Garciloga/codezero/actions/runs/'+run.id+'/jobs?per_page=20',{
     headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
     cache:'no-store',signal:AbortSignal.timeout(8000)
    });
    if(jobsResponse.ok){
     const jobs=(await jobsResponse.json())?.jobs;
     // Failure without a single provisioned runner is infrastructure evidence,
     // not a functional application test failure. Do not guess its root cause.
     runnerUnavailable=Array.isArray(jobs)&&jobs.length>0&&jobs.every((j:{conclusion:string;runner_id:number;steps:unknown[]})=>
      j.conclusion==='failure'&&j.runner_id===0&&Array.isArray(j.steps)&&j.steps.length===0);
    }
   }catch{/* Keep the ordinary failure status when job detail is unavailable. */}
  }
  return {id:run.id,status,conclusion,sha:run.head_sha,runnerUnavailable,
   url:'https://github.com/Garciloga/codezero/actions/runs/'+run.id};
 }catch{return null;}
}

async function discoverNewRoutes(){
 const token=process.env.GARCILOGA_QA_DISPATCH_TOKEN;
 const sha=process.env.VERCEL_GIT_COMMIT_SHA;
 if(!token||!sha||!/^[0-9a-f]{40}$/i.test(sha))return null;
 try{
  const response=await fetch('https://api.github.com/repos/Garciloga/codezero/git/trees/'+sha+'?recursive=1',{
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
   cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if(!response.ok)return null;
  const body=await response.json();
  if(body.truncated||!Array.isArray(body.tree))return null;
  const existing=new Set(routeBaseline.routes.map((x:{source:string})=>x.source));
  const sources=(body.tree as Array<{path:string,type:string}>)
   .filter(x=>x.type==='blob'&&/^app\/(?!api\/).+\/page\.(tsx|ts|jsx|js)$/.test(x.path))
   .map(x=>x.path.slice(4));
  const routes=sources.filter(s=>!existing.has(s)).sort();
  // Discover API-only modules and new database contracts, not only pages.
  // The comparison may be truncated by GitHub; never mistake incomplete coverage for PASS.
  let apiFiles:string[]=[];
  let migrations:string[]=[];
  let coveragePartial=true;
  try{
   const compare=await fetch('https://api.github.com/repos/Garciloga/codezero/compare/'+routeBaseline.sourceSha+'...'+sha,{
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
    cache:'no-store',signal:AbortSignal.timeout(8000)
   });
   if(compare.ok){
    const diff=await compare.json();
    const files=Array.isArray(diff.files)?diff.files:[];
    apiFiles=files.filter((x:{status:string;filename:string})=>x.status==='added'&&/^app\/api\/.+\/route\.(ts|js|mjs)$/.test(x.filename)).map((x:{filename:string})=>x.filename).sort();
    migrations=files.filter((x:{status:string;filename:string})=>x.status==='added'&&/^supabase\/migrations\/.+\.sql$/.test(x.filename)).map((x:{filename:string})=>x.filename).sort();
    coveragePartial=files.length>=300||diff.ahead_by>250;
   }
  }catch{/* Only routes verified; do not claim API coverage. */}
  return {routes,apiFiles,migrations,coveragePartial};
 }catch{return null;}
}

export default async function NaraQALab({searchParams}:{searchParams:Promise<{run?:string}>}){
 if(!previewOnly())notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 const [newRoutes,{run},registered]=await Promise.all([
  discoverNewRoutes(),searchParams,workflowReady(process.env.GARCILOGA_QA_DISPATCH_TOKEN)
 ]);
 const configured=process.env.GARCILOGA_QA_ONE_CLICK_ENABLED==='1'&&Boolean(process.env.GARCILOGA_QA_DISPATCH_TOKEN);
 const ready=configured&&registered;
 const latestRun=registered?await latestWorkflowRun(process.env.GARCILOGA_QA_DISPATCH_TOKEN):null;
 return <main className="wrap">
  <div className="nav"><div><span className="pill">NARA QA MASTER · LABORATORIO PRIVADO</span>
   <h1>Certificación de módulos</h1>
   <p className="muted">Cada cambio entra en revisión. Las pruebas deben conservar evidencias del mismo SHA y entorno.</p>
  </div><a className="btn secondary" href="/internal">Volver</a></div>
  <section className="card">
   <h2>Una ejecución para revisar el conjunto</h2>
   <p>Este control solicita a GitHub Actions el inventario, las pruebas de contrato y el recorrido real disponible en QA. <strong>No aprueba automáticamente módulos, no fusiona ni despliega a producción.</strong> Lo que no tenga un E2E completo se mantiene como BLOCKED o NOT_COVERED.</p>
   {run==='requested'&&<p role="status">GitHub aceptó la solicitud. Consulta la ejecución y su evidencia antes de aprobar una versión.</p>}
   {run==='unavailable'&&<p role="alert">La ejecución no está configurada o GitHub no aceptó el despacho. Revisar permisos, la rama por defecto y el entorno QA.</p>}
   <form action="/api/internal/nara-qa/run" method="post">
    <button className="btn" type="submit" disabled={!ready}>Ejecutar pruebas QA · todos los módulos</button>
   </form>
   {!configured&&<p className="muted">Pendiente: habilitar la función y un token restringido de GitHub Actions solo en Preview QA.</p>}
   {configured&&!registered&&<p role="status">El workflow aún no aparece habilitado en la rama principal de GitHub o no puede verificarse. El botón se mantiene bloqueado: el PR #385 sigue aislado y no se fusionará solo para activarlo.</p>}
   {latestRun&&<p role="status">Última ejecución GitHub: <strong>{latestRun.conclusion??latestRun.status}</strong> · SHA <code>{latestRun.sha.slice(0,12)}</code>. <a href={latestRun.url} target="_blank" rel="noopener noreferrer">Ver ejecución y evidencias</a>. Incluso una ejecución correcta requiere revisión de certificación por módulo.</p>}
   {latestRun?.runnerUnavailable&&<p role="alert">Infraestructura bloqueada: GitHub no asignó un runner y ninguna prueba E2E llegó a iniciarse. Revisar presupuesto/facturación, límites y permisos de GitHub Actions. No clasificar esta ejecución como error de Garciloga.</p>}
   <p><a href="https://github.com/Garciloga/codezero/actions/workflows/nara-qa-master-browser.yml" target="_blank" rel="noopener noreferrer">Ver ejecuciones y evidencias en GitHub</a></p>
  </section>
  <section className="card"><h2>Módulos catalogados ({modules.length})</h2>
   <p className="muted">Un contrato unitario en PASS no equivale a E2E. Hasta leer y aprobar evidencias por módulo, el estado es pendiente de certificación.</p>
   <div className="grid grid3">
    {modules.map(m=><article className="card" key={m.id}>
     <h3>{m.title}</h3><p className="muted">Clave: {m.id} · {m.unit.length} contratos · {m.journeys.length} recorridos previstos</p>
     <span className="pill">QA: E2E pendiente · Producción: no verificada</span>
    </article>)}
   </div>
  </section>
  <section className="card">
   <h2>14 recorridos críticos de lanzamiento</h2>
   <p className="muted">Obligaciones trasladadas del Master integral #398. La existencia de un contrato o recorrido parcial no certifica el flujo completo. El reporte de GitHub Actions conserva evidencia por SHA.</p>
   <div className="grid grid3">
    {CRITICAL_JOURNEYS.map(j=><article className="card" key={j.id}>
     <h3>{j.title}</h3><p className="muted">Módulos: {j.modules.join(', ')}</p>
     <p className="muted">Verificaciones requeridas: {j.required.length}</p>
     <span className="pill">E2E integral: requiere evidencia revisada</span>
    </article>)}
   </div>
  </section>
  <section className="card"><h2>Detección automática de rutas nuevas</h2>
   {newRoutes===null?<p role="status">Inventario remoto no disponible. La detección sigue en el workflow, pero esta pantalla no puede mostrar las novedades sin acceso de lectura al repositorio.</p>:
    newRoutes.routes.length+newRoutes.apiFiles.length+newRoutes.migrations.length===0?<p>No hay rutas nuevas respecto a la línea base revisada. Las rutas históricas sin plan siguen siendo deuda de pruebas.</p>:
    <><p>Estas rutas, APIs y migraciones nuevas deben asociarse a un módulo y recibir pruebas específicas antes de cualquier certificación.</p>
     <ul>
      {newRoutes.routes.map(s=><li key={'page:'+s}><code>app/{s}</code> — Página nueva: NOT_COVERED hasta que tenga E2E revisado</li>)}
      {newRoutes.apiFiles.map(s=><li key={'api:'+s}><code>{s}</code> — API nueva: requiere pruebas de autenticación, aislamiento y persistencia</li>)}
      {newRoutes.migrations.map(s=><li key={'db:'+s}><code>{s}</code> — Migración: requiere pruebas de datos, RLS y regresión</li>)}
     </ul>{newRoutes.coveragePartial&&<p role="status">El comparador no pudo acreditar cobertura completa de APIs y migraciones. Revisar el reporte de impacto del workflow.</p>}</>}
   <p className="muted">APIs y migraciones nuevas también se descubren por el motor de impacto de los pull requests. Un módulo sin interfaz nueva puede requerir certificación.</p>
  </section>
  <section className="card"><h2>Puerta de producción</h2>
   <p>QA E2E auténtico → aislamiento por roles y empresas → limpieza → revisión de evidencias → autorización de despliegue → smoke no destructivo del mismo SHA en producción. Ninguna etapa se presume aprobada.</p>
  </section>
 </main>;
}
