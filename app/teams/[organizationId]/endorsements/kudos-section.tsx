import {randomUUID} from 'node:crypto';
import LocalizedServer from '../../../components/localization/server';
import {LANGUAGE_TAGS} from '../../../../lib/localization/shared';
import {localeContext,serverTranslator} from '../../../../lib/localization/server';
import {KUDOS_MAX,KUDOS_MIN,KUDOS_PER_DAY,KUDOS_REASON_MAX,KUDOS_REASON_MIN} from '../../../../lib/orbit-kudos';
import type {KudosCard,KudosView} from '../../../../lib/orbit-kudos-server';
import {SKILL_ENDORSEMENT_TAGS} from '../../../../lib/orbit-skill-endorsements';
import {Button,Select,TextArea} from '../../../ui';

/** Kudos dentro de Reconocimientos. Privados por defecto; quien recibe decide si su equipo los ve. */
export async function KudosSections({org,view,hasTeam}:{org:string;view:KudosView|null;hasTeam:boolean}){
 const t=await serverTranslator(),{locale}=await localeContext();
 if(!view)return <LocalizedServer><section className="card" id="kudos"><h2>Kudos</h2><p role="alert">No pudimos cargar los kudos. Recarga la página para intentarlo de nuevo.</p></section></LocalizedServer>;
 const tag=(key:string)=>SKILL_ENDORSEMENT_TAGS.find(x=>x.key===key)?.label??key;
 const when=(iso:string)=>new Date(iso).toLocaleDateString(LANGUAGE_TAGS[locale],{day:'numeric',month:'short',year:'numeric',timeZone:'America/Mexico_City'});
 const hidden=(id:string)=><><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="kudos-act"/><input type="hidden" name="kudos_id" value={id}/></>;
 const act=(id:string,items:{value:string;label:string;variant?:'secondary'|'ghost'|'danger'}[])=><form action="/api/teams/endorsements" method="post" className="team-kudos-actions">{hidden(id)}
   {items.map(i=><Button key={i.value} type="submit" name="kudos_action" value={i.value} variant={i.variant??'secondary'}>{i.label}</Button>)}</form>;
 const body=(k:KudosCard,who:string)=><><p className="team-kudos-head"><strong translate="no">{who}</strong><span className="pill">{tag(k.skill)}</span><span className="muted">{when(k.createdAt)}</span></p>
   <blockquote className="team-kudos-text" translate="no">{k.message}</blockquote></>;
 const left=Math.max(0,KUDOS_PER_DAY-view.sentToday);
 return <LocalizedServer>
  <section className="card" id="kudos"><h2>Enviar un kudo</h2>
   <p>Agradece algo concreto a una persona de tu empresa. No influye en evaluaciones, competencias ni compensación.</p>
   {view.people.length===0?<p className="gds-empty-inline">Todavía nadie más de tu empresa ha aceptado recibir reconocimientos.</p>:left===0?<p role="status">Llegaste al límite de 10 kudos por hoy. Mañana puedes enviar más.</p>:
   <form action="/api/teams/endorsements" method="post" className="gds-stack-form">
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="kudos"/><input type="hidden" name="client_key" value={randomUUID()}/>
    <Select label="Para" name="recipient_id" mark="required" defaultValue="" placeholder="Elige a una persona" options={view.people.map(p=>({id:p.id,label:p.name}))}/>
    <Select label="Etiqueta" name="skill" mark="required" defaultValue="" placeholder="Elige una etiqueta" options={SKILL_ENDORSEMENT_TAGS.map(x=>({id:x.key,label:t(x.label)}))}/>
    <TextArea label="Mensaje" name="message" isRequired minLength={KUDOS_MIN} maxLength={KUDOS_MAX} rows={3} hint="De 10 a 280 caracteres."/>
    <Button type="submit">Enviar kudo</Button>
    <p className="muted">Te quedan {left} de {KUDOS_PER_DAY} kudos hoy.</p>
   </form>}
  </section>
  <section className="card"><h2>Kudos que recibí</h2>
   {view.received.length?<div className="team-kudos-list">{view.received.map(k=><article key={k.id}>{body(k,k.from)}
     {k.shared&&<p><span className="pill">Compartido con tu equipo</span></p>}
     {act(k.id,[...(hasTeam||k.shared?[k.shared?{value:'unshare',label:'Dejar de compartir'}:{value:'share',label:'Compartir con mi equipo'}]:[]),{value:'hide',label:'Ocultar',variant:'ghost' as const}])}
     {!k.reported&&<details><summary>Reportar</summary><form action="/api/teams/endorsements" method="post" className="gds-stack-form">{hidden(k.id)}
       <TextArea label="Motivo del reporte" name="reason" isRequired minLength={KUDOS_REASON_MIN} maxLength={KUDOS_REASON_MAX} rows={2} hint="Lo leerá una persona administradora. El kudo se oculta al reportarlo."/>
       <Button type="submit" variant="danger" name="kudos_action" value="report">Enviar reporte</Button></form></details>}
    </article>)}</div>:<p className="gds-empty-inline">Aún no recibes kudos. Para recibirlos, acepta los reconocimientos en «Mi privacidad».</p>}
   {view.hidden.length>0&&<details><summary>Ocultos · {view.hidden.length}</summary><div className="team-kudos-list">{view.hidden.map(k=><article key={k.id}>{body(k,k.from)}
     {k.reported&&!k.resolved?<p className="muted">Reportado: en revisión.</p>:act(k.id,[{value:'unhide',label:'Mostrar de nuevo'}])}</article>)}</div></details>}
  </section>
  <section className="card"><h2>Kudos que envié</h2>
   {view.sent.length?<div className="team-kudos-list">{view.sent.map(k=><article key={k.id}>{body(k,k.to)}{act(k.id,[{value:'delete',label:'Borrar',variant:'ghost'}])}</article>)}</div>:<p className="gds-empty-inline">Aún no has enviado kudos.</p>}
  </section>
  {hasTeam&&<section className="card"><h2>Compartidos en mi equipo</h2>
   {view.team.length?<div className="team-kudos-list">{view.team.map(k=><article key={k.id}>{body(k,k.from+' → '+k.to)}</article>)}</div>:<p className="gds-empty-inline">Nadie de tu equipo ha compartido un kudo todavía.</p>}
  </section>}
  {view.reports.length>0&&<section className="card"><h2>Kudos reportados</h2><p>Decide si se conservan o se eliminan. No puedes resolver reportes de kudos que enviaste o recibiste.</p>
   <div className="team-kudos-list">{view.reports.map(k=><article key={k.id}>{body(k,k.from+' → '+k.to)}
     <p><b>Motivo del reporte</b> · {when(k.reportedAt)}</p><p translate="no">{k.reason}</p>{k.deleted&&<p className="muted">Quien lo envió ya lo borró.</p>}
     {act(k.id,[{value:'keep',label:'Conservar'},{value:'remove',label:'Eliminar',variant:'danger'}])}</article>)}</div>
  </section>}
 </LocalizedServer>;
}
