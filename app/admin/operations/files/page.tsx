import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {getServerUser} from '../../../../lib/supabase-server';
import LocalizedContent from '../../../components/localization/server';
import styles from '../operations-detail.module.css';
import { Button, Checkbox } from "../../../ui";
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{result?:string;copied?:string;failed?:string}>}){
 const params=await searchParams;
 const {data:{user}}=await getServerUser();if(!user)notFound();try{await requireOwner(user.id)}catch{notFound()}
 const {data,error}=await createAdminSupabase().from('private_file_recovery').select('id,source_bucket,bytes,created_at,expires_at,restored_at').eq('state','ready').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(50);
 return <LocalizedContent><main className={`wrap gx-page gds-app ${styles.page}`}><header className="gx-heading"><p className="gx-eyebrow">Administración · Operación</p><h1>Recuperación de archivos privados</h1><p>Consulta las copias vigentes y recupera un archivo ausente sin sobrescribir contenido actual.</p></header>
 <Link className={styles.backLink} href="/admin/operations">← Volver a Operación</Link>
 {params.result==='backup'&&<p className={styles.notice} role="status">Copias creadas: {Math.max(0,Number(params.copied)||0)} · Fallos: {Math.max(0,Number(params.failed)||0)}</p>}{params.result==='restored'&&<p className={styles.notice} role="status">Archivo recuperado y verificado.</p>}{params.result==='rejected'&&<p className={`${styles.notice} ${styles.error}`} role="alert">No se realizó la recuperación. Revisa la copia y comprueba que el archivo actual no exista.</p>}
 <section className={`card ${styles.section}`}><div className={styles.sectionHead}><h2>Crear copias</h2><span className={styles.badge}>Hasta 20 archivos</span></div><p>Copias privadas de fotos, identidad empresarial y evidencias de soporte. Retención de 30 días.</p><p className={styles.callout}>Las copias se guardan en el mismo proyecto: no sustituyen un respaldo externo frente a pérdida total del proyecto.</p>
 <form action="/api/admin/operations/files" method="post" className={styles.actionForm}><input type="hidden" name="action" value="backup"/><Checkbox name="confirm" value="1" isRequired>Confirmo crear y verificar copias de hasta 20 archivos.</Checkbox><Button type="submit">Crear copias privadas</Button></form></section>
 <section className={`card ${styles.section}`}><div className={styles.sectionHead}><h2>Copias disponibles</h2><span className={styles.badge}>{data?.length??0} copias</span></div><p>Restaurar solo recupera un archivo ausente. Nunca sobrescribe una foto o evidencia que ya existe.</p>{error?<p className={`${styles.notice} ${styles.error}`} role="alert">No se pudo consultar el inventario de copias.</p>:data?.length?<div className={styles.copyList}>{data.map(r=><article className={styles.copy} key={r.id}><div className={styles.copyDetails}><code>{r.id}</code><dl><div><dt>Origen</dt><dd translate="no">{r.source_bucket}</dd></div><div><dt>Tamaño</dt><dd>{r.bytes} bytes</dd></div><div><dt>Creada</dt><dd>{r.created_at}</dd></div><div><dt>Vence</dt><dd>{r.expires_at}</dd></div></dl></div><form action="/api/admin/operations/files" method="post" className={styles.actionForm}><input type="hidden" name="action" value="restore"/><input type="hidden" name="id" value={r.id}/><Checkbox name="confirm" value="1" isRequired>Confirmo recuperar este archivo sin sobrescribir contenido actual.</Checkbox><Button variant="secondary" type="submit">Restaurar archivo ausente</Button></form></article>)}</div>:<p className={styles.empty}>No hay copias vigentes disponibles.</p>}</section>
 </main></LocalizedContent>;
}
