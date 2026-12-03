import {addComment} from './actions';
import {s,Hidden,Empty,fmtDate} from './ui';
import {nameOf,type OpsContext,type Member,type ResourceType} from '../../../../lib/business-operations/server';
import type {T} from '../../../../lib/business-operations/i18n';
import { Button, FileDrop, TextArea, TextField } from "../../../ui";

export function fileHref(org:string,path:string,name:string){return `/api/business/operations/${org}/files?path=${encodeURIComponent(path)}&name=${encodeURIComponent(name)}`;}

export function UploadForm({org,back,target,resourceType,resourceId,t,labelField}:{org:string;back:string;target:'handoff_item'|'comment'|'evidence';resourceType:string;resourceId:string;t:T;labelField?:string}){
 return <form className={s.form} action={`/api/business/operations/${org}/files`} method="post" encType="multipart/form-data">
  <Hidden org={org} back={back} extra={{target,resource_type:resourceType,resource_id:resourceId}}/>
  {labelField&&<TextField label={labelField} name="label" maxLength={300} isRequired />}
  <FileDrop label={t('common.attach')} name="file" isRequired maxBytes={5 * 1024 * 1024} accept={['application/pdf', 'image/png', 'image/jpeg', 'image/webp']} />
  <div><Button variant="secondary" type="submit">{t('common.upload')}</Button></div>
 </form>;
}

export async function Comments({c,type,id,members,back,t}:{c:OpsContext;type:ResourceType;id:string;members:Member[];back:string;t:T}){
 const {data}=await c.supabase.from('business_ops_comments').select('id,body,author_id,created_at,storage_path,file_name').eq('organization_id',c.ctx.organizationId).eq('resource_type',type).eq('resource_id',id).order('created_at').limit(200);
 const org=c.ctx.organizationId;
 return <section className={s.card} aria-labelledby={'comments-'+id}>
  <h2 id={'comments-'+id}>{t('common.comments')}</h2>
  {data?.length?<ul className={s.list}>{data.map(m=><li key={m.id} className={s.row}><div><strong>{nameOf(members,m.author_id)}</strong> <span className={s.muted}>{fmtDate(m.created_at,c.ctx.locale)}</span><p className={s.prose} style={{margin:'4px 0 0'}}>{m.body}</p>
   {m.storage_path&&<a href={fileHref(org,m.storage_path,m.file_name??'archivo')}>📎 {m.file_name}</a>}</div></li>)}</ul>:<Empty t={t}/>}
  <form className={s.form} action={addComment} style={{marginTop:12}}>
   <Hidden org={org} back={back} extra={{resource_type:type,resource_id:id}}/>
   <TextArea label={t('common.comments')} name="body" maxLength={4000} isRequired />
   <div><Button type="submit">{t('common.save')}</Button></div>
  </form>
  <details style={{marginTop:12}}><summary>{t('common.attach')}</summary>
   <UploadForm org={org} back={back} target="comment" resourceType={type} resourceId={id} t={t} labelField={t('common.comments')}/>
  </details>
 </section>;
}

export async function Audit({c,resourceIds,members,t}:{c:OpsContext;resourceIds:string[];members:Member[];t:T}){
 if(!c.lead||!resourceIds.length)return null;
 const {data}=await c.supabase.from('business_ops_audit').select('id,action,from_status,to_status,actor_id,created_at,resource_type').eq('organization_id',c.ctx.organizationId).in('resource_id',resourceIds.slice(0,100)).order('id',{ascending:false}).limit(100);
 return <details className={s.card}><summary>{t('common.audit')}</summary>
  {data?.length?<div className={s.tableWrap}><table className={s.table}><thead><tr><th>Fecha</th><th>Actor</th><th>Recurso</th><th>Acción</th><th>Estado</th></tr></thead><tbody>
   {data.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleString(c.ctx.locale==='en'?'en':'es-MX')}</td><td>{nameOf(members,a.actor_id)}</td><td>{a.resource_type.replace('business_ops_','')}</td><td>{a.action}</td><td>{a.from_status??''}{a.to_status&&a.from_status!==a.to_status?' → '+a.to_status:''}</td></tr>)}
  </tbody></table></div>:<Empty t={t}/>}
 </details>;
}
