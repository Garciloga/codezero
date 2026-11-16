'use client';

import {useCallback,useEffect,useState} from 'react';
import styles from './site-brain-admin.module.css';
import {runManualSiteSweep,type NaraSweepProgress} from '../../../lib/nara/site-manual-sweep.mjs';

type Status={
  source:string;storedPages:number|null;freshPages:number|null;stalePages:number|null;
  lastCheckedAt:string|null;autoSyncEnabled:boolean;fullCoverageVerified:boolean;
  storageApproved:boolean;
};
type Batch={
  discovered:number;visited:number;indexed:number;failures:number;
  failedUrls:string[];skipped:number;skippedUrls:string[];retired:number;added:number;updated:number;unchanged:number;
  nextOffset:number|null;batchFinished:boolean;fullCoverageVerified:boolean;
};
type Diagnostic={
  origin:string;status:'ready_for_sitemap'|'partial_bootstrap_only'|'not_ready';
  homepage:{reachable:boolean;indexable:boolean};
  sitemap:{reachable:boolean;trusted:boolean;publicUrlsFound:number|null};
  qaStorageApproved:boolean;
  recommendedNextStep:'verify_homepage'|'sync_sitemap'|'bootstrap_public_homepage'|'configure_qa_preview';
  canSyncSitemap:boolean;canBootstrap:boolean;
  fullCoverageVerified:false;pagesStoredByThisDiagnostic:0;
};
type PublicPreview={
  mode:'public_source_preview';source:string;visited:number;indexable:number;
  pages:{url:string;title:string;characters:number}[];
  failures:{url:string;reason:string}[];
  skipped:{url:string;reason:string}[];
  stored:0;storageAttempted:false;fullCoverageVerified:false;
};
type Audit={
  sitemapVerified:boolean;publicPagesDiscovered:number;freshPages:number;
  stalePages:number;missingPages:number;outOfManifestPages:number;
  coveragePercent:number|null;complete:boolean;sampleMissing:string[];
  sampleStale:string[];checkedAt:string;
};
type Docs={count:number;documents:{url:string;title:string;hashPrefix:string;lastCheckedAt:string;lastChangedAt:string;status:'current'|'obsolete'}[]};
type Quality={
  documents:number;currentDocuments:number;obsoleteDocuments:number;
  evaluation:{evaluated:number;correct:number;provisional:boolean;
    metrics:{answerAccuracyPercent:number|null;sourceAccuracyPercent:number|null;answeredPercentOfGroundedExpected:number|null;correctAbstentionPercent:number|null;latencyMsMedian:number|null;latencyMsP95:number|null};
    perModule:{module:string;total:number;correct:number}[];
    failures:{id:string;module:string;expectedStatus:string;actualStatus:string;actualSource:string|null}[]};
  editorialGaps:{id:string;label:string}[];disclaimer:string;
};
const dateText=(value:string|null)=>{
  if(!value)return 'Aún no hay lecturas verificadas';
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'Fecha no disponible':date.toLocaleString('es-MX');
};

export default function NativeSiteKnowledgeAdmin(){
  const [status,setStatus]=useState<Status|null>(null);
  const [batch,setBatch]=useState<Batch|null>(null);
  const [sweep,setSweep]=useState<NaraSweepProgress|null>(null);
  const [audit,setAudit]=useState<Audit|null>(null);
  const [bootstrap,setBootstrap]=useState<{visited:number;indexed:number;added:number;retired:number;failures:{url:string;reason:string}[];fullCoverageVerified:false}|null>(null);
  const [diagnostic,setDiagnostic]=useState<Diagnostic|null>(null);
  const [sourcePreview,setSourcePreview]=useState<PublicPreview|null>(null);
  const [docs,setDocs]=useState<Docs|null>(null);
  const [quality,setQuality]=useState<Quality|null>(null);
  const [offset,setOffset]=useState(0);
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState('');
  const load=useCallback(async()=>{
    const response=await fetch('/api/admin/nara-site-brain',{
      cache:'no-store',credentials:'same-origin'
    });
    if(!response.ok)throw new Error('El índice todavía no está disponible. Comprueba que la migración de base de datos esté aplicada.');
    const data=await response.json() as Status;
    setStatus(data);
  },[]);
  useEffect(()=>{
    let active=true;
    void load().catch(()=>{if(active)setProblem('No pude recuperar el estado del conocimiento. Verifica la configuración del servidor.');});
    return ()=>{active=false;};
  },[load]);
  async function sync(){
    if(busy)return;
    setBusy(true);setProblem('');setAudit(null);
    try{
      const response=await fetch('/api/admin/nara-site-brain',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({offset,batch:5})
      });
      if(!response.ok)throw new Error('La sincronización no se completó. Comprueba que garciloga.com/sitemap.xml sea accesible desde el servidor.');
      const result=await response.json() as Batch;
      setBatch(result);setOffset(result.nextOffset??0);
      await load();
    }catch(error){setProblem(error instanceof Error?error.message:'Error inesperado');}
    finally{setBusy(false);}
  }
  /**
   * One explicit owner action, at most nine batches of five public URLs.
   * No cron, no privileged browser key, no unbounded retry loop.
   * The final audit is a separate authenticated read-only API request.
   */
  async function syncAll(){
    if(busy||status?.storageApproved!==true)return;
    // Resume after the safe batch limit; restarting at 0 would never get past
    // the first 45 URLs of a larger sitemap.
    const startOffset=sweep&&!sweep.finished?sweep.nextOffset:0;
    setBusy(true);setProblem('');setAudit(null);
    // Keep the saved cursor while resuming, so a failed first batch can be retried.
    if(startOffset===0)setSweep(null);
    setDocs(null);setQuality(null);setBatch(null);
    try{
      const result=await runManualSiteSweep({
        maxBatches:9,startOffset,
        onProgress:progress=>{
          setSweep(progress);
          setOffset(progress.nextOffset);
          setBatch(progress.lastBatch as Batch);
        },
        syncBatch:async cursor=>{
          const response=await fetch('/api/admin/nara-site-brain',{
            method:'POST',credentials:'same-origin',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({offset:cursor,batch:5})
          });
          if(response.status===429)throw new Error(
            'Se alcanzó el límite de solicitudes. Espera 10 minutos y continúa desde el siguiente lote; no se confirmó cobertura completa.');
          if(!response.ok)throw new Error(
            'Un lote no pudo sincronizarse. No se confirmará cobertura completa. Puedes reintentar desde el siguiente lote.');
          return await response.json() as Batch;
        },
        audit:async()=>{
          const response=await fetch('/api/admin/nara-site-brain',{
            method:'POST',credentials:'same-origin',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({mode:'audit'})
          });
          if(!response.ok)throw new Error(
            'Las páginas se revisaron, pero no fue posible auditar la cobertura real.');
          return await response.json() as Audit;
        }
      });
      if(result.coverage)setAudit(result.coverage as Audit);
      if(!result.finished)setProblem(
        'Se alcanzó el límite seguro de lotes por ejecución. Continúa desde la siguiente tanda para evitar exceder los límites de solicitudes.');
      else if(!result.verified)setProblem(
        'La revisión terminó, pero hubo páginas fallidas, omitidas o cobertura incompleta. Consulta los indicadores antes de afirmar que Nara aprendió todo.');
      setOffset(result.nextOffset);
      await load();
    }catch(error){
      setProblem(error instanceof Error?error.message:'No pude completar la revisión pública.');
      void load().catch(()=>{});
    }finally{setBusy(false);}
  }

  async function bootstrapPublicSite(){
    if(busy)return;
    setBusy(true);setProblem('');setAudit(null);setBootstrap(null);
    try{
      const response=await fetch('/api/admin/nara-site-brain',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode:'bootstrap'})
      });
      if(!response.ok&&!([207].includes(response.status)))
        throw new Error('No pude explorar las páginas públicas de Garciloga. Revisa la conexión del servidor.');
      setBootstrap(await response.json());
      await load();
    }catch(error){setProblem(error instanceof Error?error.message:'Error inesperado');}
    finally{setBusy(false);}
  }

  async function runAudit(){
    if(busy)return;
    setBusy(true);setProblem('');
    try{
      const response=await fetch('/api/admin/nara-site-brain',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode:'audit'})
      });
      if(!response.ok)throw new Error('No pude verificar la cobertura. Revisa el sitemap y el estado de la base de datos.');
      setAudit(await response.json() as Audit);
    }catch(error){setProblem(error instanceof Error?error.message:'Error inesperado');}
    finally{setBusy(false);}
  }
  async function previewPublicSources(){
    if(busy)return;
    setBusy(true);setProblem('');setSourcePreview(null);
    try{
      const response=await fetch('/api/admin/nara-site-brain',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode:'preview'})
      });
      if(!response.ok)throw new Error(
        'No fue posible leer la portada desde el servidor. No se almacenó contenido.');
      setSourcePreview(await response.json() as PublicPreview);
    }catch(error){
      setProblem(error instanceof Error?error.message:'Error al comprobar fuentes públicas');
    }finally{setBusy(false);}
  }

  async function ownerView<T>(mode:'documents'|'quality',apply:(value:T)=>void,failure:string){
    if(busy)return;
    setBusy(true);setProblem('');
    try{
      const response=await fetch('/api/admin/nara-site-brain',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode})
      });
      if(!response.ok)throw new Error(failure);
      apply(await response.json() as T);
    }catch(error){setProblem(error instanceof Error?error.message:'Error inesperado');}
    finally{setBusy(false);}
  }
  const showDocuments=()=>ownerView<Docs>('documents',setDocs,'No pude listar los documentos aprendidos.');
  const showQuality=()=>ownerView<Quality>('quality',setQuality,'No pude calcular los indicadores de calidad.');

  async function checkConnection(){
    if(busy)return;
    setBusy(true);setProblem('');setDiagnostic(null);
    try{
      const response=await fetch('/api/admin/nara-site-brain',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode:'diagnostic'})
      });
      if(!response.ok)throw new Error('El sitemap aún no es accesible desde Garciloga. No se importó contenido.');
      setDiagnostic(await response.json() as Diagnostic);
    }catch(error){setProblem(error instanceof Error?error.message:'Error inesperado');}
    finally{setBusy(false);}
  }
  return <div className={styles.workspace}>
    <section className={styles.stats} aria-label="Estado del conocimiento">
      <div className={styles.metric}><span>Páginas almacenadas</span><strong>{status?.storedPages??'—'}</strong></div>
      <div className={styles.metric}><span>Revisadas en 30 días</span><strong>{status?.freshPages??'—'}</strong></div>
      <div className={styles.metric}><span>Necesitan revisión</span><strong>{status?.stalePages??'—'}</strong></div>
    </section>
    <section className={styles.panel}>
      <h2>Aprendizaje controlado</h2>
      <p>Origen exclusivo: <a href="https://garciloga.com" target="_blank" rel="noopener noreferrer">garciloga.com</a>. Solo se incluyen páginas públicas visibles. Nunca se leen pantallas de empleados, clientes, organizaciones ni datos privados.</p>
      {status&&!status.storageApproved&&<p className={styles.error} role="alert">
        La biblioteca de Nara aún no está conectada a Garciloga QA.
        Verifica las variables de Preview antes de intentar importar páginas.
        Producción permanece protegida.
      </p>}
      <p className={styles.details}>Última página revisada: {dateText(status?.lastCheckedAt??null)}</p>
      <p className={styles.details}>Actualización automática: <strong>{status?.autoSyncEnabled?'Configurada':'Desactivada'}</strong>. La cobertura del sitio completo debe verificarse después de sincronizar el sitemap.</p>
      <div className={styles.controls}>
        <button className="btn" type="button" disabled={busy||status?.storageApproved!==true} onClick={syncAll}>
          {busy&&sweep?'Sincronizando el sitemap…':sweep&&!sweep.finished?'Continuar sincronización del sitemap (QA)':'Sincronizar toda la web pública (QA)'}
        </button>
        <button className="btn secondary" type="button" disabled={busy||status?.storageApproved!==true} onClick={sync}>
          {busy?'Revisando Garciloga…':offset>0?'Continuar con las siguientes 5 páginas':'Revisar 5 páginas de Garciloga'}
        </button>
        <button className="btn secondary" type="button" disabled={busy||status?.storageApproved!==true} onClick={runAudit}>
          {busy?'Procesando…':'Auditar cobertura real'}
        </button>
        <button className="btn secondary" type="button" disabled={busy||status?.storageApproved!==true} onClick={bootstrapPublicSite}>
          {busy?'Explorando…':'Explorar hasta 5 páginas públicas'}
        </button>
        <button className="btn secondary" type="button" disabled={busy} onClick={checkConnection}>
          {busy?'Comprobando…':'Probar conexión al sitio'}
        </button>
        <button className="btn secondary" type="button" disabled={busy||status?.storageApproved!==true} onClick={showDocuments}>
          {busy?'Cargando…':'Ver documentos aprendidos'}
        </button>
        <button className="btn secondary" type="button" disabled={busy||status?.storageApproved!==true} onClick={showQuality}>
          {busy?'Calculando…':'Medir calidad y lagunas'}
        </button>
        <button className="btn secondary" type="button" disabled={busy} onClick={previewPublicSources}>
          {busy?'Comprobando…':'Inspeccionar 3 páginas sin guardar'}
        </button>
      </div>
      {sweep&&<div className={styles.receipt} role="status" aria-live="polite">
        <h3>Sincronización manual del sitemap</h3>
        <p>Lotes revisados: <strong>{sweep.batches}</strong>. Páginas públicas descubiertas: <strong>{sweep.discovered}</strong>.
          Visitadas en esta ejecución: <strong>{sweep.totals.visited}</strong>.
          Indexadas: <strong>{sweep.totals.indexed}</strong>.
          Errores: <strong>{sweep.totals.failures}</strong>.
          Omitidas: <strong>{sweep.totals.skipped}</strong>.</p>
        <p>{busy?'Comprobando lotes de hasta cinco páginas, bajo tu sesión autorizada…':
          sweep.finished?'Último lote procesado. Consulta la auditoría independiente de cobertura.':
          'Revisión parcial. Continúa desde el siguiente lote cuando corresponda.'}</p>
      </div>}
      {sourcePreview&&<div className={styles.receipt} role="status">
        <h3>Inspección pública sin almacenamiento</h3>
        <p>Visitadas: <strong>{sourcePreview.visited}</strong>.
          Indexables: <strong>{sourcePreview.indexable}</strong>.
          Errores: {sourcePreview.failures.length}.
          Omitidas: {sourcePreview.skipped.length}.</p>
        {sourcePreview.pages.length>0&&<ul>
          {sourcePreview.pages.map(page=><li key={page.url}>
            <a href={page.url} target="_blank" rel="noopener noreferrer">{page.title}</a>
            {' · '+page.characters+' caracteres'}
          </li>)}
        </ul>}
        <p>No se guardó contenido ni se comprobó cobertura total.</p>
      </div>}
      {diagnostic&&<div className={styles.receipt} role="status">
        <h3>Diagnóstico de conectividad</h3>
        <p>Portada pública:
          <strong>{diagnostic.homepage.indexable?' Accesible e indexable':
            diagnostic.homepage.reachable?' Accesible, sin contenido indexable':' No accesible desde el servidor'}</strong>.
        </p>
        <p>Sitemap: <strong>{diagnostic.sitemap.trusted?
          diagnostic.sitemap.publicUrlsFound+' URLs públicas detectadas':
          'No verificado'}</strong>.
          Almacenamiento aprobado: <strong>{diagnostic.qaStorageApproved?'Sí':'Sin confirmar'}</strong>.
        </p>
        <p>{diagnostic.recommendedNextStep==='sync_sitemap'?
          'Puedes revisar el siguiente lote de páginas del sitemap.':
          diagnostic.recommendedNextStep==='bootstrap_public_homepage'?
          'El sitemap no está disponible; puedes explorar parcialmente la portada.':
          diagnostic.recommendedNextStep==='configure_qa_preview'?
          'La web responde. Antes de aprender, conecta este entorno Preview a Garciloga QA.':
          'Comprueba la accesibilidad y el contenido público de la portada antes de importar.'}</p>
        <p>Prueba de solo lectura: 0 páginas almacenadas y ninguna cobertura afirmada.</p>
      </div>}
      {bootstrap&&<div className={styles.receipt} role="status">
        <h3>Aprendizaje parcial desde la portada</h3>
        <p>Visitadas: <strong>{bootstrap.visited}</strong>.
          Indexadas: <strong>{bootstrap.indexed}</strong>.
          Nuevas: {bootstrap.added}. Retiradas: {bootstrap.retired}.
          Errores: {bootstrap.failures.length}.</p>
        <p>La exploración no sustituye al sitemap ni demuestra que Nara conozca toda la plataforma.</p>
      </div>}
      {audit&&<div className={styles.receipt} aria-live="polite">
        <h3>Cobertura pública verificada</h3>
        <p><strong>{audit.coveragePercent===null?'No disponible':audit.coveragePercent+'%'}</strong> del sitemap público con páginas revisadas en los últimos 30 días. No representa el conocimiento de pantallas privadas.</p>
        <p>URLs publicadas: {audit.publicPagesDiscovered}. Vigentes: {audit.freshPages}.
          Pendientes: {audit.missingPages}. Caducadas: {audit.stalePages}.
          Fuera del sitemap: {audit.outOfManifestPages}.</p>
        {audit.sampleMissing.length>0&&<p>Ejemplos pendientes: {audit.sampleMissing.slice(0,5).join(', ')}</p>}
        {audit.sampleStale.length>0&&<p>Ejemplos por actualizar: {audit.sampleStale.slice(0,5).join(', ')}</p>}
        <p>{audit.complete?'El índice cubre los URLs públicos enumerados y vigentes en este sitemap; falta verificar exactitud de respuestas.':'Todavía no se puede afirmar cobertura completa.'}</p>
      </div>}
      {docs&&<div className={styles.receipt} aria-live="polite">
        <h3>Documentos aprendidos ({docs.count})</h3>
        <p>Vigentes: {docs.documents.filter(d=>d.status==='current').length}. Obsoletos (más de 30 días sin revisión, no alimentan respuestas): {docs.documents.filter(d=>d.status==='obsolete').length}.</p>
        <ul>{docs.documents.map(d=><li key={d.url}>
          <a href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a>
          {' · '+(d.status==='current'?'vigente':'obsoleto')+' · verificado '+dateText(d.lastCheckedAt)+' · huella '+d.hashPrefix}
        </li>)}</ul>
      </div>}
      {quality&&<div className={styles.receipt} aria-live="polite">
        <h3>Indicadores de calidad (diagnóstico)</h3>
        <p>{quality.disclaimer}</p>
        <p>Documentos vigentes: <strong>{quality.currentDocuments}</strong> de {quality.documents}. Preguntas evaluadas: {quality.evaluation.evaluated}.</p>
        <p>Respuestas correctas: <strong>{quality.evaluation.metrics.answerAccuracyPercent??'—'}%</strong>.
          Fuente correcta: {quality.evaluation.metrics.sourceAccuracyPercent??'—'}%.
          Respondidas: {quality.evaluation.metrics.answeredPercentOfGroundedExpected??'—'}%.
          Abstenciones correctas: {quality.evaluation.metrics.correctAbstentionPercent??'—'}%.
          Latencia mediana: {quality.evaluation.metrics.latencyMsMedian??'—'} ms (p95 {quality.evaluation.metrics.latencyMsP95??'—'} ms).</p>
        <ul>{quality.evaluation.perModule.map(m=><li key={m.module}>{m.module}: {m.correct}/{m.total}</li>)}</ul>
        {quality.evaluation.failures.length>0&&<p>Casos con problemas: {quality.evaluation.failures.map(f=>f.id).join(', ')}.</p>}
        {quality.editorialGaps.length>0&&<p>Temas sin documentación pública (requieren revisión editorial): {quality.editorialGaps.map(g=>g.label).join(', ')}.</p>}
      </div>}
      {problem&&<p className={styles.error} role="alert">{problem}</p>}
      {batch&&<div className={styles.receipt} role="status">
        <h3>Último lote</h3>
        <p>Páginas descubiertas en el sitemap: <strong>{batch.discovered}</strong>. Revisadas: <strong>{batch.visited}</strong>. Indexadas: <strong>{batch.indexed}</strong>.</p>
        <p>Nuevas: {batch.added}. Actualizadas: {batch.updated}. Sin cambios: {batch.unchanged}. Errores: {batch.failures}. Páginas no indexables: {batch.skipped}. Documentos obsoletos retirados: {batch.retired}.</p>
        {(batch.failures>0||batch.skipped>0)&&<p>Algunas páginas no pudieron leerse o no tenían contenido público indexable; no se consideran aprendidas.</p>}
        {batch.nextOffset===null&&<p>Último lote alcanzado. Verifica los errores antes de considerar completa la cobertura.</p>}
      </div>}
    </section>
    <section className={styles.panel}>
      <h2>Reglas permanentes de conocimiento</h2>
      <ul>
        <li>No se conecta con modelos generativos de terceros ni con internet fuera de Garciloga.</li>
        <li>La respuesta se limita a extractos citados de páginas verificadas.</li>
        <li>Las páginas con más de 30 días sin revisión dejan de alimentar respuestas.</li>
        <li>La ingesta automática nunca concede permisos ni modifica pagos, usuarios o contenidos.</li>
        <li>Si falta información, Nara debe reconocerlo en lugar de inventarla.</li>
      </ul>
    </section>
  </div>;
}
