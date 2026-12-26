import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireOps,directory,nameOf} from '../../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../../lib/business-operations/i18n';
import {handoffActions,deadlineState} from '../../../../../../lib/business-operations/domain.mjs';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {Shell,Card,Empty,Hidden,Pill,base,s,fmtDate} from '../../ui';
import {Comments,Audit,UploadForm,fileHref} from '../../blocks';
import {handoffTransition,addHandoffItem,toggleHandoffItem,removeHandoffItem} from '../../actions';
import { Button, DatePicker, TextArea, TextField } from "../../../../../ui";

type Props={params:Promise<{organizationId:string;id:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
const KIND:Record<string,string>={history:'Historial relevante',commitment:'Compromisos pendientes',checklist:'Checklist de transferencia',file:'Archivos autorizados'};
export default async function HandoffDetail({params,searchParams}:Props){
 const {organizationId,id}=await params;if(!isUuid(id))notFound();
 const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId,me=c.ctx.actorId;
 const [members,hr,ir]=await Promise.all([directory(c),c.supabase.from('business_ops_handoffs').select('*').eq('id',id).eq('organization_id',org).maybeSingle(),c.supabase.from('business_ops_handoff_items').select('*').eq('handoff_id',id).order('created_at')]);
 const h=hr.data;if(!h)notFound();
 const items=ir.data??[];const back=`${base(org)}/handoff/${id}`;
 const editable=['draft','rejected','incomplete'].includes(h.status)&&(c.lead||me===h.from_user||me===h.created_by);
 const canTick=!['closed','cancelled'].includes(h.status);
 const actions=handoffActions(h,me,c.lead);
 const pending=items.filter(i=>['checklist','commitment'].includes(i.kind)&&!i.done).length;
 return <Shell org={org} company={c.companyName} active="handoff" t={t} title={h.title} search={await searchParams}>
  <p><Link href={base(org)+'/handoff'}>← {t('common.back')}</Link></p>
  <div className={s.two}>
   <div style={{display:'grid',gap:16}}>
    <Card title="Expediente" id="file">
     <div className={s.inline}><Pill value={h.status} t={t}/>{canTick&&<Pill value={deadlineState(h.due_at)} t={t} prefix="deadline"/>}</div>
     <dl style={{display:'grid',gridTemplateColumns:'max-content 1fr',gap:'6px 14px',marginTop:12}}>
      <dt>Saliente</dt><dd>{nameOf(members,h.from_user)} · {h.from_department??'—'}</dd>
      <dt>Entrante</dt><dd>{nameOf(members,h.to_user)} · {h.to_department??'—'}</dd>
      <dt>Cliente</dt><dd>{h.client_ref??'—'}</dd><dt>{t('common.due')}</dt><dd>{fmtDate(h.due_at,c.ctx.locale)}</dd>
      <dt>Enviada</dt><dd>{fmtDate(h.sent_at,c.ctx.locale)}</dd><dt>Recepción</dt><dd>{fmtDate(h.received_at,c.ctx.locale)}</dd><dt>Cierre</dt><dd>{fmtDate(h.closed_at,c.ctx.locale)}</dd>
     </dl>
     {h.history_summary&&<p className={s.prose}>{h.history_summary}</p>}
     {h.response_note&&<p role="note" className={s.alert} data-tone="error">{t('common.reason')}: {h.response_note}</p>}
    </Card>
    {(['history','commitment','checklist','file'] as const).map(kind=>{const list=items.filter(i=>i.kind===kind);return <Card key={kind} title={KIND[kind]} id={'k-'+kind}>
     {list.length?<ul className={s.list}>{list.map(i=><li key={i.id} className={s.row}>
      <div>{kind==='file'&&i.storage_path?<a href={fileHref(org,i.storage_path,i.file_name??'archivo')}>📎 {i.label}</a>:<strong>{i.label}</strong>}{i.detail&&<div className={s.muted}>{i.detail}</div>}{i.due_at&&<div className={s.muted}>{fmtDate(i.due_at,c.ctx.locale)}</div>}</div>
      <div className={s.inline}>
       {(kind==='checklist'||kind==='commitment')&&<form action={toggleHandoffItem}><Hidden org={org} back={back} extra={{id:i.id,done:i.done?'0':'1'}}/><Button variant={(i.done)?'primary':'secondary'} type="submit" disabled={!canTick} aria-pressed={i.done}>{i.done?'✓ '+nameOf(members,i.done_by):'Marcar'}</Button></form>}
       {editable&&<form action={removeHandoffItem}><Hidden org={org} back={back} extra={{id:i.id}}/><Button variant="danger" type="submit" aria-label={'Eliminar '+i.label}>✕</Button></form>}
      </div></li>)}</ul>:<Empty t={t}/>}
     {editable&&kind!=='file'&&<form className={s.form} action={addHandoffItem} style={{marginTop:10}}>
      <Hidden org={org} back={back} extra={{handoff_id:id,kind}}/>
      <TextField label="Elemento" name="label" maxLength={300} isRequired />
      <TextField label="Detalle" name="detail" maxLength={2000} />
      {kind==='commitment'&&<DatePicker label={t('common.due')} name="due_at" />}
      <div><Button variant="secondary" type="submit">Agregar</Button></div>
     </form>}
     {editable&&kind==='file'&&<UploadForm org={org} back={back} target="handoff_item" resourceType="handoff" resourceId={id} t={t} labelField="Descripción del archivo"/>}
    </Card>;})}
   </div>
   <div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title={t('common.actions')} id="act">
     {pending>0&&h.status==='accepted'&&<p className={s.muted}>{pending} elementos pendientes antes del cierre.</p>}
     {actions.length?<div style={{display:'grid',gap:10}}>{actions.map(a=><form key={a} className={s.form} action={handoffTransition}>
      <Hidden org={org} back={back} extra={{id,status:a}}/>
      {(a==='rejected'||a==='incomplete')&&<TextArea label={t('common.reason')} name="response_note" maxLength={2000} minLength={3} isRequired />}
      <Button variant={(a==='cancelled'||a==='rejected')?'danger':'primary'} type="submit">{t('action.'+a)}</Button>
     </form>)}</div>:<p className={s.muted}>Sin acciones disponibles para tu rol en este estado.</p>}
    </Card>
    <Comments c={c} type="handoff" id={id} members={members} back={back} t={t}/>
    <Audit c={c} resourceIds={[id,...items.map(i=>i.id)]} members={members} t={t}/>
   </div>
  </div>
 </Shell>;
}
