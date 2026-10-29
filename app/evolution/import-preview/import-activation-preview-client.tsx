'use client';

import {useState} from 'react';
import {
 parseActivationReadiness,type ActivationReadiness,type ReadinessBlocker,
} from '../../../lib/future-modules/activation-readiness-contract';
import styles from './import-preview.module.css';

const blockerText:Record<ReadinessBlocker,string>={
 HANDOFF_NOT_APPROVED:'La segunda autorización administrativa todavía no está aprobada.',
 STAGING_CHANGED:'Los registros o sus vínculos cambiaron; se requiere nueva revisión.',
 CONTRACT_UNAVAILABLE:'No hay un contrato empresarial activo y vigente.',
 CAPACITY_CHANGED:'Los cupos disponibles ya no cubren este lote.',
 ACCOUNT_ACCEPTANCE_REQUIRED:'Cada persona deberá aceptar su incorporación por el flujo oficial.',
 POSITION_ASSIGNMENT_PENDING:'Las rutas profesionales aún no se han asignado a cuentas verificadas.',
 ACTIVATION_WORKER_DISABLED:'La activación y el envío de invitaciones están deshabilitados.',
};

export default function ImportActivationPreviewClient({
 organizationId,batchId,
}:{organizationId:string;batchId:string}){
 const [preview,setPreview]=useState<ActivationReadiness|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 async function refresh(){
  if(loading)return;
  setLoading(true);setError('');setPreview(null);
  try{
   const response=await fetch('/api/evolution/import-activation-preview?'+
    new URLSearchParams({organization_id:organizationId,batch_id:batchId}),{
     method:'GET',credentials:'same-origin',cache:'no-store',
    });
   const data:unknown=await response.json().catch(()=>null);
   if(!response.ok)throw Error('La preparación futura todavía no está disponible.');
   const result=parseActivationReadiness(data,batchId);
   if(!result)throw Error('No fue posible verificar las condiciones del lote.');
   setPreview(result);
  }catch(e){
   setError(e instanceof Error?e.message:'No fue posible consultar el plan.');
  }finally{setLoading(false);}
 }
 return <section className={styles.report}
   aria-label="Previsualización de futura activación profesional">
   <div className={styles.reportHeader}>
    <h3>Preparación de incorporación profesional</h3>
    <span className={styles.state}>Solo consulta</span>
   </div>
   <p className={styles.help}>
    Evalúa la vigencia de la aprobación, los cupos empresariales y las rutas
    propuestas. Los resultados no reservan lugares, crean cuentas,
    envían invitaciones ni activan asignaciones.
   </p>
   <div className={styles.actions}>
    <button type="button" className={styles.secondary} disabled={loading}
     onClick={()=>void refresh()}>
     {loading?'Consultando…':'Revisar condiciones de incorporación'}
    </button>
   </div>
   {error&&<p className={styles.error} role="alert">{error}</p>}
   {preview&&<>
    <div className={styles.batchMeta}>
     <div><span>Plan administrativo</span>
      <strong>{preview.readyForFutureWorkflow?
       'Revisable para una futura implementación':
       'Requiere atención antes de una futura implementación'}</strong></div>
     <div><span>Registros previstos</span><strong>{preview.rowCount}</strong></div>
     <div><span>Cupos disponibles al consultar</span>
      <strong>{preview.availableSeatsSnapshot}</strong></div>
     <div><span>Contrato vigente</span>
      <strong>{preview.contractValid?'Sí':'No'}</strong></div>
     <div><span>Aprobación y vínculos vigentes</span>
      <strong>{preview.reviewApproved&&preview.reviewValid?'Sí':'No'}</strong></div>
    </div>
    <p className={styles.disclaimer}>Los cupos consultados son una fotografía
     del momento; no están reservados y pueden cambiar.</p>
    {preview.positionGroups.length>0&&<div className={styles.tableScroll}
       role="region" tabIndex={0} aria-label="Rutas profesionales por grupo">
      <table><thead><tr><th>Ruta profesional prevista</th>
       <th>Personas</th></tr></thead><tbody>
       {preview.positionGroups.map(g=><tr key={g.positionKey}>
        <td>{g.positionKey.replaceAll('_',' ')}</td><td>{g.count}</td>
       </tr>)}
      </tbody></table>
     </div>}
    <p className={styles.help}>
     Solo se muestran rutas con cinco o más personas. Las rutas de grupos
     pequeños no se identifican individualmente.
    </p>
    <div className={styles.report}>
     <h4>Condiciones y pasos pendientes</h4>
     <ul>{preview.blockers.map(code=><li key={code}>{blockerText[code]}</li>)}</ul>
    </div>
    <p className={styles.disclaimer}>
     Activaciones: {preview.accountsCreated} · Invitaciones enviadas: {preview.invitationsSent}
     · Asignaciones efectivas: {preview.positionsAssigned} · Cupos reservados:
     {preview.seatsReserved}. <strong>Ninguna activación se puede ejecutar desde esta pantalla.</strong>
    </p>
   </>}
  </section>;
}
