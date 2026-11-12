'use client';

import {useCallback,useEffect,useState} from 'react';
import styles from './site-brain-admin.module.css';

type Status={
  source:string;storedPages:number;freshPages:number;stalePages:number;
  lastCheckedAt:string|null;autoSyncEnabled:boolean;fullCoverageVerified:boolean;
};
type Batch={
  discovered:number;visited:number;indexed:number;failures:number;
  failedUrls:string[];added:number;updated:number;unchanged:number;
  nextOffset:number|null;complete:boolean;
};
const dateText=(value:string|null)=>{
  if(!value)return 'Aún no hay lecturas verificadas';
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'Fecha no disponible':date.toLocaleString('es-MX');
};

export default function NativeSiteKnowledgeAdmin(){
  const [status,setStatus]=useState<Status|null>(null);
  const [batch,setBatch]=useState<Batch|null>(null);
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
    setBusy(true);setProblem('');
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
  return <div className={styles.workspace}>
    <section className={styles.stats} aria-label="Estado del conocimiento">
      <div className={styles.metric}><span>Páginas almacenadas</span><strong>{status?.storedPages??'—'}</strong></div>
      <div className={styles.metric}><span>Revisadas en 30 días</span><strong>{status?.freshPages??'—'}</strong></div>
      <div className={styles.metric}><span>Necesitan revisión</span><strong>{status?.stalePages??'—'}</strong></div>
    </section>
    <section className={styles.panel}>
      <h2>Aprendizaje controlado</h2>
      <p>Origen exclusivo: <a href="https://garciloga.com" target="_blank" rel="noopener noreferrer">garciloga.com</a>. Solo se incluyen páginas públicas visibles. Nunca se leen pantallas de empleados, clientes, organizaciones ni datos privados.</p>
      <p className={styles.details}>Última página revisada: {dateText(status?.lastCheckedAt??null)}</p>
      <p className={styles.details}>Actualización automática: <strong>{status?.autoSyncEnabled?'Configurada':'Desactivada'}</strong>. La cobertura del sitio completo debe verificarse después de sincronizar el sitemap.</p>
      <button className="btn" type="button" disabled={busy} onClick={sync}>
        {busy?'Revisando Garciloga…':offset>0?'Continuar con las siguientes 5 páginas':'Revisar 5 páginas de Garciloga'}
      </button>
      {problem&&<p className={styles.error} role="alert">{problem}</p>}
      {batch&&<div className={styles.receipt} role="status">
        <h3>Último lote</h3>
        <p>Páginas descubiertas en el sitemap: <strong>{batch.discovered}</strong>. Revisadas: <strong>{batch.visited}</strong>. Indexadas: <strong>{batch.indexed}</strong>.</p>
        <p>Nuevas: {batch.added}. Actualizadas: {batch.updated}. Sin cambios: {batch.unchanged}. Errores: {batch.failures}.</p>
        {batch.failures>0&&<p>Algunas páginas no pudieron leerse; no se consideran aprendidas.</p>}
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
