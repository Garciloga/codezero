import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {getServerUser} from '../../../../lib/supabase-server';
import LocalizedContent from '../../../components/localization/server';
import { Button, Checkbox } from "../../../ui";
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{result?:string;copied?:string;failed?:string}>}){
 const params=await searchParams;
 const {data:{user}}=await getServerUser();if(!user)notFound();try{await requireOwner(user.id)}catch{notFound()}
 const {data,error}=await createAdminSupabase().from('private_file_recovery').select('id,source_bucket,bytes,created_at,expires_at,restored_at').eq('state','ready').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(50);
 return <LocalizedContent><main className="wrap"><header className="gx-heading"><h1>Recuperación de archivos privados</h1></header>{params.result==='backup'&&<p role="status">Copias creadas: {Math.max(0,Number(params.copied)||0)} · Fallos: {Math.max(0,Number(params.failed)||0)}</p>}{params.result==='restored'&&<p role="status">Archivo recuperado y verificado.</p>}{params.result==='rejected'&&<p role="alert">No se realizó la recuperación. Revisa la copia y comprueba que el archivo actual no exista.</p>}<p><Link href="/admin/operations">Volver a Operación</Link></p><p>Copias privadas de fotos, identidad empresarial y evidencias de soporte. Retención de 30 días. Las copias se guardan en el mismo proyecto: no sustituyen un respaldo externo frente a pérdida total del proyecto.</p>
 <form action="/api/admin/operations/files" method="post" className="card"><input type="hidden" name="action" value="backup"/><Checkbox name="confirm" value="1" isRequired>Confirmo crear y verificar copias de hasta 20 archivos.</Checkbox><Button type="submit">Crear copias privadas</Button></form>
 {error?<p role="alert">No se pudo consultar el inventario de copias.</p>:<section className="card"><h2>Copias disponibles</h2><p>Restaurar solo recupera un archivo ausente. Nunca sobrescribe una foto o evidencia que ya existe.</p>{data?.map(r=><article className="card" key={r.id}><p><code>{r.id}</code> · <span translate="no">{r.source_bucket}</span> · {r.bytes} bytes · {r.created_at} · {r.expires_at}</p><form action="/api/admin/operations/files" method="post"><input type="hidden" name="action" value="restore"/><input type="hidden" name="id" value={r.id}/><Checkbox name="confirm" value="1" isRequired>Confirmo recuperar este archivo sin sobrescribir contenido actual.</Checkbox><Button variant="secondary" type="submit">Restaurar archivo ausente</Button></form></article>)}</section>}
 </main></LocalizedContent>;
}
