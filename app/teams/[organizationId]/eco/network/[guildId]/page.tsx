import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../../components/localization/server';
import {ecosystemEnabled,searchThreads} from '../../../../../../lib/eco/ecosystem';
import {ecoContext,ITEM_COLUMNS,orgPeople,type EcoItem} from '../../../../../../lib/eco/server';
import {createServerSupabase} from '../../../../../../lib/supabase-server';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {Act,Body,Flash} from '../../ui';
import { Button, TextArea, TextField } from "../../../../../ui";
import "../../../../../design-system/tokens.css";
import "../../../../../design-system/app-components.css";
export const dynamic='force-dynamic';

/**
 * Comunidad pública de otra organización (Guilds de la red). La lectura pasa por RLS (eco_can_view):
 * solo personas empleadas con Guilds activo la ven. No se exponen nombres de autores de otras empresas
 * ni datos de la organización dueña; la moderación la hace esa organización.
 */
export default async function NetworkGuild({params,searchParams}:{params:Promise<{organizationId:string;guildId:string}>;searchParams:Promise<{done?:string;error?:string;q?:string}>}){
 const {organizationId:org,guildId}=await params;if(!ecosystemEnabled()||!isUuid(guildId))notFound();
 const c=await ecoContext(org);if(!c)redirect('/dashboard');
 if(c.partner||!c.modules.find(m=>m.key==='guilds')?.enabled)notFound();
 const supabase=await createServerSupabase();
 const g=await supabase.from('eco_items').select(ITEM_COLUMNS+',organization_id').eq('id',guildId).eq('module_key','guilds').eq('state','published').maybeSingle();
 const guild=g.data as unknown as (EcoItem&{organization_id:string})|null;
 if(!guild||(guild.content as {visibility?:string}).visibility!=='public')notFound();
 if(guild.organization_id===org)redirect(`/teams/${org}/eco/guilds/${guild.id}`);
 const q=await searchParams;
 const [posts,joined,people]=await Promise.all([
  supabase.from('eco_posts').select('id,parent_id,author_id,author_org,title,body,resource_url,created_at').eq('guild_id',guild.id).order('created_at',{ascending:true}).limit(300),
  c.admin.from('eco_network_guild_members').select('user_id').eq('guild_id',guild.id).eq('user_id',c.user.id).maybeSingle(),
  orgPeople(c)]);
 const name=new Map(people.map(p=>[p.user_id,p.display_name]));
 const who=(p:{author_id:string;author_org:string})=>p.author_org===org?(name.get(p.author_id)??'Persona de tu organización'):'Persona de otra organización';
 const extra={view_org:org};
 const list=posts.data??[];
 const matches=searchThreads(list,q.q??'');
 return <LocalizedContent><main className="wrap gx-page gds-app eco eco-item" data-module="guilds">
  <nav aria-label="Ruta"><Link prefetch={false} href={`/teams/${org}/eco`}>Academia 360°</Link> › <Link prefetch={false} href={`/teams/${org}/eco/guilds`}>Guilds</Link></nav>
  <header className="gx-heading"><p className="gx-eyebrow">Comunidad de la red</p><h1>{guild.title}</h1></header>{guild.summary&&<p className="eco-lead">{guild.summary}</p>}
  <Flash q={q}/>{posts.error&&<p role="alert">No pudimos cargar las publicaciones.</p>}
  <p role="note">Comunidad pública de otra organización. Comparte solo lo que puedas publicar fuera de tu empresa: nada de datos de clientes, personas o información interna.</p>
  {(guild.content as {body?:string}).body&&<section className="card"><Body text={(guild.content as {body:string}).body}/></section>}
  <section className="card eco-guild" aria-label="Conversación">
   <div className="eco-row">{joined.data?<Act org={guild.organization_id} action="guild_leave" module="guilds" item={guild.id} extra={extra} label="Salir" secondary/>:<Act org={guild.organization_id} action="guild_join" module="guilds" item={guild.id} extra={extra} label="Unirme"/>}</div>
   <form className="eco-search" role="search" method="get"><TextField label="Buscar en la conversación" labelHidden name="q" type="search" placeholder="Buscar en publicaciones y respuestas" defaultValue={q.q}/><Button variant="secondary" type="submit">Buscar</Button></form>
   {q.q&&!matches.size&&<p className="eco-empty">Sin resultados en esta comunidad.</p>}
   {list.filter(p=>!p.parent_id&&matches.has(p.id)).map(p=><article key={p.id} className="eco-post"><h2>{p.title??'Publicación'}</h2><p className="muted">{who(p)} · {new Date(p.created_at).toLocaleDateString('es-MX')}</p><Body text={p.body}/>
    {p.resource_url&&<p><a href={p.resource_url} target="_blank" rel="noopener noreferrer nofollow">Recurso</a></p>}
    <ul className="eco-replies">{list.filter(r=>r.parent_id===p.id).map(r=><li key={r.id}><strong>{who(r)}:</strong> {r.body}</li>)}</ul>
    <div className="eco-row">
     <Act org={guild.organization_id} action="post" module="guilds" item={guild.id} extra={{...extra,parent_id:p.id}} label="Responder" secondary><TextField label="Respuesta" labelHidden name="body" isRequired minLength={2} maxLength={8000} placeholder="Escribe una respuesta"/></Act>
     <Act org={guild.organization_id} action="report" module="guilds" item={guild.id} extra={{...extra,post_id:p.id,reason:'Reportado desde la red'}} label="Reportar" secondary/></div>
   </article>)}
   {!list.some(p=>!p.parent_id)&&<p className="eco-empty">Todavía no hay publicaciones.</p>}
   <form method="post" action="/api/teams/eco" className="eco-inline"><h2>Nueva publicación</h2>
    <input type="hidden" name="organization_id" value={guild.organization_id}/><input type="hidden" name="action" value="post"/><input type="hidden" name="module" value="guilds"/><input type="hidden" name="item_id" value={guild.id}/><input type="hidden" name="view_org" value={org}/>
    <TextField label="Título" name="title" maxLength={200} minLength={3} /><TextArea label="Mensaje" name="body" maxLength={8000} minLength={2} isRequired rows={4} />
    <TextField label="Enlace a recurso (https, opcional)" name="resource_url" /><Button type="submit">Publicar</Button></form>
  </section>
  <p><Link className="btn secondary" href={`/teams/${org}/eco/guilds`}>Volver</Link></p>
 </main></LocalizedContent>;
}
